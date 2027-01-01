import "dotenv/config";
import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import { YSocketIO } from "y-socket.io/dist/server";
import { prisma } from "./lib/prisma"
import * as Y from "yjs";
import { canJoin } from "./auth";

if (!process.env.NEXTAUTH_SECRET) {
    throw new Error("NEXTAUTH_SECRET is required and must match the client's");
}

async function saveDocumentState(doc_id: string, ydoc: any) {
    try {
        const YDocState = Buffer.from(Y.encodeStateAsUpdate(ydoc))
        await prisma.document.update({
            where: {
                id: doc_id
            },
            data: {
                yjs_state: YDocState,
                updated_at: new Date()
            }
        })
    } catch (error) {
        console.error(`Failed to save document ${doc_id}:`, error)
    }
}

async function loadDocumentState(docId: string, ydoc: any) {
    try {
        const document = await prisma.document.findUnique({
            where: { id: docId },
            select: { yjs_state: true }
        })

        if (document?.yjs_state) {
            Y.applyUpdate(ydoc, new Uint8Array(document.yjs_state))
            console.log(`Loaded existing state for document ${docId}`)
        }
    } catch (error) {
        console.error(`Failed to load document ${docId}:`, error)
    }
}

const app = express()
app.use(cors({
    origin: "http://localhost:3000",
    credentials: true,
}))

const httpServer = http.createServer(app)

const io = new Server(httpServer, {
    cors: {
        origin: "http://localhost:3000",
        methods: ["GET", "POST"],
        credentials: true,
    }
})

const saveTimeouts = new Map<string, NodeJS.Timeout>();

const ROOM_PREFIX = "/yjs|";

// Check access to the document actually being opened, which is named by the
// namespace. Query values are not trusted because the browser can set anything.
io.on("new_namespace", (namespace) => {
    if (!namespace.name.startsWith(ROOM_PREFIX)) return;
    const docId = namespace.name.slice(ROOM_PREFIX.length);

    namespace.use(async (socket, next) => {
        try {
            if (await canJoin(docId, socket.handshake.auth.token)) return next();
        } catch (error) {
            console.error(`Access check failed for document ${docId}:`, error);
        }
        next(new Error("Unauthorized"));
    });
});

const ysocketio = new YSocketIO(io);

ysocketio.initialize();


ysocketio.on('document-loaded', async (docName: string, ydoc: Y.Doc) => {
    console.log(`Document created: ${docName}`)
    await loadDocumentState(docName, ydoc)
});

ysocketio.on('document-destroy', async (docName: string, ydoc: Y.Doc) => {
    console.log(`Document destroyed: ${docName}`)
    await saveDocumentState(docName, ydoc)
});

ysocketio.on('document-update', async (docName: string, ydoc: Y.Doc, update: Uint8Array) => {
    if (saveTimeouts.has(docName)) {
        clearTimeout(saveTimeouts.get(docName))
    }

    const timeout = setTimeout(async () => {
        await saveDocumentState(docName, ydoc)
        saveTimeouts.delete(docName)
    }, 5000)

    saveTimeouts.set(docName, timeout)
});


setInterval(async () => {
    const activeDocuments = ysocketio.documents
    if (activeDocuments.size != 0) {
        for (const [docName, ydoc] of activeDocuments) {
            await saveDocumentState(docName, ydoc)
        }
    }
    console.log(`Periodic save completed for ${activeDocuments.size} documents`)
}, 12000)

httpServer.listen(8080, () => {
    console.log(`WebSocket server is running at http://localhost:8080`);
});