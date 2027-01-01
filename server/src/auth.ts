import { decode } from "next-auth/jwt";
import { prisma } from "./lib/prisma";

/** Checks the token from /api/collab-token and returns the user's email. */
export async function verifyToken(token: unknown): Promise<string | null> {
    if (typeof token !== "string") return null;
    try {
        const payload = await decode({
            token,
            secret: process.env.NEXTAUTH_SECRET!,
            salt: "collab"
        });
        return payload?.email ?? null;
    } catch {
        return null; // Expired or forged
    }
}

/** Only owners and editors may join, because anyone connected can send edits. */
export async function canJoin(documentId: string, token: unknown): Promise<boolean> {
    const email = await verifyToken(token);
    if (!email) return false;

    const entry = await prisma.document_Permissions.findFirst({
        where: {
            document_id: documentId,
            OR: [{ email }, { user: { email } }]
        }
    });
    return entry?.permission_level === "OWNER" || entry?.permission_level === "EDITOR";
}
