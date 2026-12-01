'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { describeFailureNow, mapNameFromFile, safeFileName } from '@/lib/formMessages';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { fileInputClasses, inputClasses, selectClasses } from '@/components/ui/styles';
import type { CompendiumSourceKind } from '@/lib/types';

type Errors = { name?: string; file?: string; form?: string };

export function AdminUploadForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [kind, setKind] = useState<CompendiumSourceKind>('book');
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState<string | null>(null);

  const handleFile = (f: File | null) => {
    setDone(null);
    setFile(f);
    setErrors({});
    if (f && !nameTouched) setName(mapNameFromFile(f.name));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDone(null);
    const next: Errors = {};
    if (!file) next.file = 'Choose a Markdown (.md) file.';
    else if (!/\.md$/i.test(file.name)) next.file = 'That file is not a .md file. Choose a Markdown file.';
    if (!name.trim()) next.name = 'Give the document a name.';
    if (next.file || next.name) {
      setErrors(next);
      return;
    }
    setErrors({});
    if (!file) return;

    setPending(true);
    const supabase = createClient();

    const path = `${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error: uploadError } = await supabase.storage.from('compendium').upload(path, file);
    if (uploadError) {
      setPending(false);
      setErrors({ form: describeFailureNow(uploadError, 'upload the document') });
      return;
    }

    const docName = name.trim();
    const { error: insertError } = await supabase
      .from('compendium_sources')
      .insert({ name: docName, kind, file_path: path, uploaded_by: userId });
    setPending(false);

    if (insertError) {
      void supabase.storage.from('compendium').remove([path]);
      setErrors({ form: describeFailureNow(insertError, 'save the document') });
      return;
    }
    setName('');
    setNameTouched(false);
    setFile(null);
    setInputKey((k) => k + 1);
    setDone(docName);
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3 rounded-md border border-line bg-slate p-4">
      <h2 className="text-section">Upload document</h2>
      <Field label="Document name" hint="For example: Player's Handbook 2024." error={errors.name}>
        {(props) => (
          <input
            {...props}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameTouched(true);
            }}
            autoComplete="off"
            className={inputClasses}
          />
        )}
      </Field>
      <Field label="Type">
        {(props) => (
          <select {...props} value={kind} onChange={(e) => setKind(e.target.value as CompendiumSourceKind)} className={selectClasses}>
            <option value="book">Book</option>
            <option value="adventure">Adventure</option>
            <option value="other">Other</option>
          </select>
        )}
      </Field>
      <Field label="Markdown file (.md)" error={errors.file}>
        {(props) => (
          <input
            {...props}
            key={inputKey}
            type="file"
            accept=".md,text/markdown"
            onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
            className={fileInputClasses}
          />
        )}
      </Field>
      <Button type="submit" loading={pending}>
        {pending ? 'Uploading...' : 'Upload document'}
      </Button>
      {errors.form && <Notice tone="error">{errors.form}</Notice>}
      {done && <Notice tone="success">Uploaded {done}.</Notice>}
    </form>
  );
}
