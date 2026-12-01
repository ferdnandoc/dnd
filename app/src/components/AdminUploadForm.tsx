'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { buttonClasses } from '@/components/ui/styles';
import type { CompendiumSourceKind } from '@/lib/types';

export function AdminUploadForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CompendiumSourceKind>('book');
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!file) {
      setError('Choose a .md file.');
      return;
    }
    if (!name.trim()) {
      setError('Give the document a name.');
      return;
    }

    setPending(true);
    const supabase = createClient();

    const path = `${crypto.randomUUID()}-${file.name}`;
    const { error: uploadError } = await supabase.storage.from('compendium').upload(path, file);
    if (uploadError) {
      setPending(false);
      setError(uploadError.message);
      return;
    }

    const { error: insertError } = await supabase
      .from('compendium_sources')
      .insert({ name: name.trim(), kind, file_path: path, uploaded_by: userId });
    setPending(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }
    setName('');
    setFile(null);
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2 rounded-md border border-line bg-slate p-4">
      <p className="text-aux font-semibold text-bone">Upload document</p>
      <div className="flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name (e.g. Player's Handbook 2024)"
          className="flex-1 min-w-0 rounded-md border border-line-strong bg-ink px-3 py-2 text-body text-bone placeholder:text-mist"
        />
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as CompendiumSourceKind)}
          className="min-w-0 rounded-md border border-line-strong bg-ink px-3 py-2 text-body text-bone placeholder:text-mist"
        >
          <option value="book">Book</option>
          <option value="adventure">Adventure</option>
          <option value="other">Other</option>
        </select>
      </div>
      <input
        type="file"
        accept=".md,text/markdown"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="w-full text-sm text-mist"
      />
      <button
        type="submit"
        disabled={pending}
        className={buttonClasses('primary')}
      >
        {pending ? 'Uploading...' : 'Upload'}
      </button>
      {error && <p className="text-sm text-danger-soft">{error}</p>}
    </form>
  );
}
