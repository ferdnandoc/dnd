export function TextBlock({ title, text }: { title: string; text: string }) {
  if (text.trim() === '') return null;
  return (
    <section className="rounded-md border border-zinc-800 p-3">
      <h2 className="mb-1 text-sm font-medium text-zinc-300">{title}</h2>
      <p className="whitespace-pre-wrap text-sm text-zinc-300">{text}</p>
    </section>
  );
}
