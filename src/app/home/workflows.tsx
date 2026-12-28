import Link from "next/link";
import { Icon, cx, type IconName } from "@/components/ui";

type Workflow = { href: string; title: string; line: string; icon: IconName; main?: boolean };

const WORKFLOWS: readonly Workflow[] = [
  { href: "/daily", title: "Daily", line: "Three channel drafts from one topic and the angle you pick.", icon: "pen-line", main: true },
  { href: "/week", title: "Week", line: "Seven days of posts from one brief, ready to review and export.", icon: "calendar-days", main: true },
  { href: "/carousel", title: "Carousel", line: "Slide decks as PNG or PDF, with a live preview.", icon: "gallery-horizontal-end" },
  { href: "/voice", title: "Voice", line: "Drafts that sound like you, from 3 to 5 writing samples.", icon: "feather" },
  { href: "/settings", title: "Settings", line: "Feature switches, key status and model routing.", icon: "settings" },
];

const CARD =
  "group grid h-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 rounded-xl border border-border bg-surface p-4 shadow-1 transition-[border-color,box-shadow] hover:border-accent-line focus-visible:border-accent-line @3xs:grid-cols-[auto_minmax(0,1fr)_auto] @2xl:grid-cols-[minmax(0,1fr)_auto]";
const CHIP =
  "grid size-10 place-items-center rounded-lg border border-border bg-sunken text-muted transition-colors group-hover:border-accent-line group-hover:bg-accent-soft group-hover:text-accent-text group-focus-visible:border-accent-line group-focus-visible:bg-accent-soft group-focus-visible:text-accent-text";
const TEXT =
  "col-span-2 row-start-2 mt-3 grid min-w-0 gap-0.5 @3xs:col-span-1 @3xs:col-start-2 @3xs:row-start-1 @3xs:mt-0 @2xl:col-span-2 @2xl:col-start-1 @2xl:row-start-2";
const ARROW =
  "col-start-2 row-start-1 flex h-10 items-center text-subtle transition-transform group-hover:translate-x-1 group-hover:text-accent-text group-focus-visible:translate-x-1 group-focus-visible:text-accent-text @3xs:col-start-3 @2xl:col-start-2";

const SIZE = {
  main: { card: "@2xl:p-6", text: "@2xl:mt-5", arrow: "", title: "text-lg" },
  side: {
    card: "@4xl:grid-cols-[auto_minmax(0,1fr)_auto]",
    text: "@2xl:mt-3 @4xl:col-span-1 @4xl:col-start-2 @4xl:row-start-1 @4xl:mt-0",
    arrow: "@4xl:col-start-3",
    title: "text-base",
  },
} as const;

function WorkflowCard({ href, title, line, icon, main }: Workflow) {
  const size = main ? SIZE.main : SIZE.side;
  return (
    <Link href={href} className={cx(CARD, size.card)}>
      <span aria-hidden="true" className={CHIP}>
        <Icon name={icon} size={20} />
      </span>
      <div className={cx(TEXT, size.text)}>
        <h3 className={cx("font-semibold text-foreground", size.title)}>{title}</h3>
        <p className="text-sm text-muted">{line}</p>
      </div>
      <span aria-hidden="true" className={cx(ARROW, size.arrow)}>
        <Icon name="arrow-right" />
      </span>
    </Link>
  );
}

export function Workflows() {
  return (
    <nav aria-label="Workflow navigation">
      <h2 className="text-overline uppercase text-subtle">Workflows</h2>
      <ul className="mt-3 grid grid-cols-1 gap-3 @2xl:grid-cols-6">
        {WORKFLOWS.map((item) => (
          <li key={item.href} className={item.main ? "@2xl:col-span-3" : "@2xl:col-span-2"}>
            <WorkflowCard {...item} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
