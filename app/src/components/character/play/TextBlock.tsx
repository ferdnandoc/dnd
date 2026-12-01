export function TextBlock({ title, text }: { title: string; text: string }) {
  if (text.trim() === '') return null;
  return (
    <section className="rounded-md border border-line bg-slate p-4">
      <h2 className="mb-1 text-section">{title}</h2>
      <p className="whitespace-pre-wrap text-aux text-bone">{text}</p>
    </section>
  );
}
