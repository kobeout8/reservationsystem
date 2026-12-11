export function BotanicalFlourish({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-3 ${className}`} aria-hidden="true">
      <span className="h-px w-12 bg-[#C8B18E]/70" />
      <svg
        width="28"
        height="16"
        viewBox="0 0 28 16"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="text-[#556B57]"
      >
        <path
          d="M14 14C14 8 10 4 4 3C6 8 9 12 14 14Z"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14 14C14 8 18 4 24 3C22 8 19 12 14 14Z"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="14" cy="3" r="1.3" fill="currentColor" />
      </svg>
      <span className="h-px w-12 bg-[#C8B18E]/70" />
    </div>
  );
}
