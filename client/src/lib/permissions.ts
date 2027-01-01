import { prisma } from "@/lib/prisma";

/** The user's access level for a document, or null if they have none. */
export async function getPermission(documentId: string, email: string) {
    const entry = await prisma.document_Permissions.findFirst({
        where: {
            document_id: documentId,
            OR: [{ email }, { user: { email } }]
        }
    })
    return entry?.permission_level ?? null
}
