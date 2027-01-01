import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/authOptions'
import { prisma } from '@/lib/prisma'
import { getPermission } from '@/lib/permissions'

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions)
    if (!session || !session.user?.id) {
        return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
    }

    const { id, title, content, live } = await req.json()

    try {
        if (!id) {
            const resp = await prisma.document.create({
                data: {
                    title,
                    content,
                    owner_id: session.user.id,
                    permissions: {
                        create: {
                            email: session.user.email,
                            permission_level: 'OWNER'
                        }
                    }
                }
            })
            return NextResponse.json({ message: "Document saved successfully", doc: resp })
        } else {
            const permission = await getPermission(id, session.user.email)
            if (permission !== 'OWNER' && permission !== 'EDITOR') {
                return NextResponse.json({ message: "You cannot edit this document" }, { status: 403 })
            }

            const resp = await prisma.document.update({
                where: { id },
                // Edits made outside a live session make the saved live state out of date
                data: { title, content, ...(!live && { yjs_state: null }) }
            })
            return NextResponse.json({ message: "Document updated successfully", doc: resp })
        }
    } catch (err) {
        console.error("Error saving doc:", err)
        return NextResponse.json({ message: "Error saving doc" }, { status: 500 })
    }
}