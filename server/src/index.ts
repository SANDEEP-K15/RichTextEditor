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

type LiveDocument = Y.Doc & { name: string };

async function saveDocumentState(doc_id: string, ydoc: Y.Doc) {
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

const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3000";
const PORT = Number(process.env.PORT) || 8080;

const app = express()
app.use(cors({
    origin: CLIENT_URL,
    credentials: true,
}))

const httpServer = http.createServer(app)

const io = new Server(httpServer, {
    cors: {
        origin: CLIENT_URL,
        methods: ["GET", "POST"],
        credentials: true,
    }
})

const saveTimeouts = new Map<string, NodeJS.Timeout>();
// States read during the access check, waiting for their document to open
const savedStates = new Map<string, Uint8Array>();

const ROOM_PREFIX = "/yjs|";

// Check access to the document actually being opened, which is named by the
// namespace. Query values are not trusted because the browser can set anything.
io.on("new_namespace", (namespace) => {
    if (!namespace.name.startsWith(ROOM_PREFIX)) return;
    const docId = namespace.name.slice(ROOM_PREFIX.length);

    namespace.use(async (socket, next) => {
        try {
            if (await canJoin(docId, socket.handshake.auth.token)) {
                if (!ysocketio.documents.has(docId)) {
                    const saved = await prisma.document.findUnique({
                        where: { id: docId },
                        select: { yjs_state: true }
                    });
                    if (saved?.yjs_state) savedStates.set(docId, new Uint8Array(saved.yjs_state));
                }
                return next();
            }
        } catch (error) {
            console.error(`Access check failed for document ${docId}:`, error);
        }
        next(new Error("Unauthorized"));
    });
});

const ysocketio = new YSocketIO(io);

ysocketio.initialize();


// Runs before the first client syncs, so nobody ever sees a half-loaded document
ysocketio.on('document-loaded', (ydoc: LiveDocument) => {
    const state = savedStates.get(ydoc.name)
    savedStates.delete(ydoc.name)
    if (state) {
        Y.applyUpdate(ydoc, state)
        console.log(`Loaded existing state for document ${ydoc.name}`)
    }
});

ysocketio.on('document-update', (ydoc: LiveDocument) => {
    clearTimeout(saveTimeouts.get(ydoc.name))
    saveTimeouts.set(ydoc.name, setTimeout(() => {
        saveTimeouts.delete(ydoc.name)
        saveDocumentState(ydoc.name, ydoc)
    }, 5000))
});

ysocketio.on('all-document-connections-closed', async (ydoc: LiveDocument) => {
    clearTimeout(saveTimeouts.get(ydoc.name))
    saveTimeouts.delete(ydoc.name)
    await saveDocumentState(ydoc.name, ydoc)

    // Unload it, unless someone joined again while it was saving
    if (io.of(ROOM_PREFIX + ydoc.name).sockets.size === 0) {
        await ydoc.destroy()
    }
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

httpServer.listen(PORT, () => {
    console.log(`WebSocket server is running on port ${PORT}`);
});