import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { encode } from "next-auth/jwt";
import { authOptions } from "@/lib/authOptions";

/** A short-lived token that proves who the user is to the collaboration server. */
export async function GET() {
    const session = await getServerSession(authOptions)
    if (!session?.user?.email) {
        return NextResponse.json({ msg: "Unauthorized" }, { status: 401 })
    }

    const token = await encode({
        token: { email: session.user.email },
        secret: process.env.NEXTAUTH_SECRET!,
        salt: "collab",
        maxAge: 60
    })
    return NextResponse.json({ token })
}
