'use client'

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger, DialogClose } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useState } from "react"
import axios from "axios"

export default function ShareModal({ doc_id }: { doc_id: string }) {
    const [email, setEmail] = useState("")
    const [permission, setPermission] = useState("VIEWER")
    const [message, setMessage] = useState("")

    const handleShare = async () => {
        if (!doc_id) {
            setMessage("Save the document before sharing it.")
            return
        }
        try {
            await axios.post('/api/docs/share', { doc_id, email, permission }, { withCredentials: true })
            setMessage(`Shared with ${email}.`)
        } catch (error) {
            console.error("Error sharing document:", error)
            setMessage("Could not share the document. Only owners can share, and only once per person.")
        }
    }

    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-3 text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                >
                    Share
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Share this document</DialogTitle>
                </DialogHeader>

                <div className="grid gap-4 py-2">
                    <div className="grid gap-2">
                        <Label htmlFor="email">Email</Label>
                        <Input
                            id="email"
                            type="email"
                            value={email}
                            placeholder="name@example.com"
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="permission">Permission</Label>
                        <Select value={permission} onValueChange={setPermission}>
                            <SelectTrigger id="permission">
                                <SelectValue placeholder="Select permission" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="OWNER">Owner</SelectItem>
                                <SelectItem value="EDITOR">Editor</SelectItem>
                                <SelectItem value="VIEWER">Viewer</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {message && <p role="status" className="text-sm text-gray-600">{message}</p>}

                <DialogFooter className="mt-2">
                    <DialogClose asChild>
                        <Button variant="outline">Cancel</Button>
                    </DialogClose>
                    <Button onClick={handleShare}>Share</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
