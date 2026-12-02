const SPINES = ["bg-spine-1", "bg-spine-2", "bg-spine-3", "bg-spine-4", "bg-spine-5"];

/**
 * Decorative book cover drawn from the title, so every book gets a stable colour.
 * @param props - title and author
 * @param props.title - book title
 * @param props.author - book author
 * @returns the cover element
 */
export function BookSpine({ title, author }: { title: string; author: string }): React.JSX.Element {
  let hash = 0;
  for (const ch of title) {
    hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) % 997;
  }
  const color = SPINES[hash % SPINES.length] ?? "bg-spine-1";
  return (
    <div
      className={`${color} relative flex h-44 flex-col justify-between overflow-hidden rounded-md p-4 text-spine-foreground shadow-md`}
    >
      <div className="absolute inset-y-0 left-3 w-px bg-spine-foreground/30" />
      <p className="pl-3 font-display text-lg font-semibold leading-tight line-clamp-3">{title}</p>
      <p className="pl-3 text-xs uppercase tracking-widest opacity-80 truncate">{author}</p>
    </div>
  );
}
