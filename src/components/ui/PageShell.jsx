export default function PageShell({ className = "", children }) {
  return (
    <main
      className={`mx-auto w-full max-w-[1440px] px-4 pb-28 pt-20 sm:px-6 lg:px-10 lg:pb-16 lg:pt-24 ${className}`}
    >
      {children}
    </main>
  );
}
