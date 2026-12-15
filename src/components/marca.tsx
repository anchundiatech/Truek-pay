import Image from "next/image";
import Link from "next/link";

export function Brand({ href = "/dashboard" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-3">
      <Image src="/icon.svg" alt="" width={36} height={36} unoptimized />
      <span className="text-2xl font-black tracking-tight">
        truek<span className="text-primary"> pay</span>
      </span>
    </Link>
  );
}
