import type { Metadata } from "next";
import { Barlow } from "next/font/google";
import Link from "next/link";
import {
  Mail,
  QrCode,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  CreateArt,
  JarScene,
  ProgressArt,
  ShareArt,
} from "@/components/landing-art";
import { Brand } from "@/components/marca";
import { getConfig } from "@/lib/server/config";

const headingFont = Barlow({ subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: { absolute: "TRUEK PAY · Group collections with USDC" },
  description: "Group collections. Together we do more.",
  alternates: { canonical: "/" },
};

const steps = [
  {
    Art: CreateArt,
    title: "Create the collection",
    text: "Give it a name, a goal and a deadline. Sign in with your email and your wallet is created for you.",
  },
  {
    Art: ShareArt,
    title: "Share the link",
    text: "Send it on WhatsApp or show the QR code. No account needed to view it.",
  },
  {
    Art: ProgressArt,
    title: "Watch it grow",
    text: "Each contribution counts once it is verified on the Solana network.",
  },
];

const features = [
  {
    Icon: Wallet,
    title: "Straight to your wallet",
    text: "Money goes from the contributor to the organizer. Truek Pay never holds it.",
  },
  {
    Icon: ShieldCheck,
    title: "Clear totals",
    text: "The total comes from confirmed payments, not screenshots. Every contribution has a receipt.",
  },
  {
    Icon: QrCode,
    title: "Pay from your phone",
    text: "Contribute USDC from the browser or by scanning a Solana Pay QR code.",
  },
  {
    Icon: Mail,
    title: "Just your email",
    text: "We send you a sign-in code. Nothing to install, no secret phrases to write down.",
  },
];

const questions = [
  {
    question: "What is USDC?",
    answer:
      "A digital currency designed to always be worth one US dollar. Truek Pay measures goals and totals in it.",
  },
  {
    question: "Do I need an account to view a collection?",
    answer:
      "No. Anyone with the link can view it. You use your email to contribute or create your own.",
  },
  {
    question: "Does it cost anything?",
    answer:
      "The Solana network charges a small fee in SOL for each transaction, so your wallet needs a little SOL besides the USDC.",
  },
  {
    question: "Can a contribution be undone?",
    answer:
      "No. Solana payments are final. Check who is organizing before you confirm.",
  },
];

export default function LandingPage() {
  const isTestNetwork = !getConfig().esMainnet;
  const heading = `${headingFont.className} font-bold text-balance`;

  return (
    <div className="flex-1 bg-white text-base-content">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-6">
        <Brand href="/" />
        <Link href="/login" className="btn btn-primary border-0 rounded-full px-6">
          Log in
        </Link>
      </header>

      <main>
        <div className="relative isolate overflow-hidden">
          {/* Soft shape that runs from the hero into the next section */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1440 900"
            preserveAspectRatio="none"
            className="absolute inset-0 -z-10 h-full w-full text-base-200 opacity-70"
          >
            <path
              fill="currentColor"
              d="M1440 250C1240 330 1040 250 850 330c-190 80-70 190-330 200C300 540 120 450 0 540v290c240 90 420-10 700 20s520 90 740-30Z"
            />
          </svg>

          <section className="mx-auto grid max-w-5xl items-center gap-8 px-6 pt-8 pb-16 md:grid-cols-2 md:pt-12">
            <div>
              <h1 className={`${heading} text-4xl leading-tight md:text-5xl`}>
                Raise money together without chasing anyone
              </h1>
              <p className="mt-4 max-w-sm opacity-70">
                Group collections for gifts, trips, celebrations, emergencies and shared expenses. One link, and everyone sees how much is left.
              </p>
              <Link
                href="/colectas/nueva"
                className="btn btn-primary border-0 btn-lg mt-8 rounded-full px-8 text-sm uppercase"
              >
                Create my collection
              </Link>
              {isTestNetwork && (
                <p className="mt-4 text-sm opacity-60">
                  Test version: no real money
                </p>
              )}
            </div>
            <JarScene />
          </section>

          <section
            id="como-funciona"
            className="mx-auto max-w-5xl px-6 py-16 text-center"
          >
            <h2 className={`${heading} mx-auto max-w-lg text-3xl md:text-4xl`}>
              No more spreadsheets
            </h2>
            <p className="mx-auto mt-4 max-w-md opacity-70">
              Share a link and watch the group raise the money, without tracking who already paid.
            </p>
            <ol className="mt-12 grid gap-12 md:grid-cols-3">
              {steps.map(({ Art, title, text }) => (
                <li key={title} className="flex flex-col items-center">
                  <Art />
                  <h3 className={`${headingFont.className} mt-4 text-lg font-semibold`}>
                    {title}
                  </h3>
                  <p className="mt-2 max-w-64 text-sm opacity-70">{text}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <section className="mx-auto max-w-5xl px-6 py-16 text-center">
          <h2 className={`${heading} text-3xl md:text-4xl`}>
            Made for groups
          </h2>
          <ul className="mt-12 grid gap-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            {features.map(({ Icon, title, text }) => (
              <li key={title} className="flex flex-col items-center">
                <span className="flex size-16 items-center justify-center rounded-[40%_60%_55%_45%] bg-accent/15 text-accent">
                  <Icon size={28} strokeWidth={1.75} />
                </span>
                <h3 className={`${headingFont.className} mt-4 text-lg font-semibold`}>
                  {title}
                </h3>
                <p className="mt-2 max-w-64 text-sm opacity-70">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-2xl px-6 py-16">
          <h2 className={`${heading} text-center text-3xl md:text-4xl`}>
            Frequently asked questions
          </h2>
          <div className="mt-8 divide-y divide-base-content/10 border-y border-base-content/10">
            {questions.map(({ question, answer }) => (
              <details key={question} className="collapse-arrow collapse rounded-none">
                <summary className="collapse-title px-0 font-medium">
                  {question}
                </summary>
                <p className="collapse-content px-0 text-sm opacity-70">
                  {answer}
                </p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-6 py-16 text-center">
          <h2 className={`${heading} text-3xl md:text-4xl`}>
            Together we do more
          </h2>
          <p className="mt-4 opacity-70">
            Create your first collection and share the link with your group.
          </p>
          <Link
            href="/register"
            className="btn btn-primary border-0 btn-lg mt-8 rounded-full px-8 text-sm uppercase"
          >
            Get started
          </Link>
        </section>
      </main>

      <footer className="border-t border-base-content/10 px-6 py-8 text-center text-sm">
        <p className="opacity-60">TRUEK PAY · Group collections on Solana</p>
      </footer>
    </div>
  );
}
