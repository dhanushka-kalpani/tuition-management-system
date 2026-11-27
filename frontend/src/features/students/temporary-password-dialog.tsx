import { Check, Copy, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Shows a generated password exactly once so the teacher can pass it on to the student. */
export function TemporaryPasswordDialog({ credentials, onClose }: { credentials: { name: string; login: string; password: string } | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!credentials) return;
    await navigator.clipboard.writeText(`Login: ${credentials.login}\nPassword: ${credentials.password}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open={Boolean(credentials)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" /> Sign-in details for {credentials?.name}
          </DialogTitle>
          <DialogDescription>Share these with the student. This password won’t be shown again — they can change it after signing in.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 rounded-lg bg-muted p-4 font-mono text-sm">
          <p>
            <span className="text-muted-foreground">Login:</span> {credentials?.login}
          </p>
          <p>
            <span className="text-muted-foreground">Password:</span> <span className="font-semibold">{credentials?.password}</span>
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={copy}>
            {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
