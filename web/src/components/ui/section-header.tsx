import { ArrowRight } from "lucide-react";
import { T } from "./T";
import Link from "@/components/ui/LocaleLink";
import { SectionTitle } from "@/components/ui/SectionTitle";

interface SectionHeaderProps {
  title: string;
  href?: string;
  linkText?: string;
}

export function SectionHeader({ title, href, linkText }: SectionHeaderProps) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <SectionTitle className="mb-0"><T text={title} /></SectionTitle>
      {href && linkText ? <Link className="text-body text-ink-2 hover:text-accent inline-flex min-h-11 items-center gap-2 shrink-0" href={href}><T text={linkText} /><ArrowRight aria-hidden="true" size={16} /></Link> : null}
    </div>
  );
}
