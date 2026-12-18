import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BriefReady — Turn unclear requests into clear project briefs",
  description:
    "BriefReady helps freelancers and small teams convert vague client project requests into clear, structured, and reviewable project briefs.",
};

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var t = localStorage.getItem('briefready.theme') || 'system';
    var isDark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-[#f4f7fb] text-[#0b1f3a] transition-colors duration-200 dark:bg-[#090e1a] dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
