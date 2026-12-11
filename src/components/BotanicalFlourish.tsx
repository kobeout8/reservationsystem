export function BotanicalFlourish({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-3 ${className}`} aria-hidden="true">
      <span className="h-px w-14 bg-gradient-to-r from-transparent via-[#B89768]/75 to-[#B89768]" />
      <svg
        width="64"
        height="22"
        viewBox="0 0 64 22"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Left olive branch */}
        <path
          d="M28 13C21 13 14 11 6 11"
          stroke="#556B57"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <path
          d="M22 12C20 8 16 6 12 7C14 10 18 12 22 12Z"
          stroke="#556B57"
          strokeWidth="1"
          fill="#556B57"
          fillOpacity="0.14"
        />
        <path
          d="M15 12C13 15 9 17 5 16C7 13 11 11 15 12Z"
          stroke="#556B57"
          strokeWidth="1"
          fill="#556B57"
          fillOpacity="0.14"
        />
        {/* Right olive branch */}
        <path
          d="M36 13C43 13 50 11 58 11"
          stroke="#556B57"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <path
          d="M42 12C44 8 48 6 52 7C50 10 46 12 42 12Z"
          stroke="#556B57"
          strokeWidth="1"
          fill="#556B57"
          fillOpacity="0.14"
        />
        <path
          d="M49 12C51 15 55 17 59 16C57 13 53 11 49 12Z"
          stroke="#556B57"
          strokeWidth="1"
          fill="#556B57"
          fillOpacity="0.14"
        />
        {/* Center wild-rose blossom & antique gold accents */}
        <circle cx="32" cy="11" r="3.4" stroke="#C48B84" strokeWidth="1.1" fill="#C48B84" fillOpacity="0.22" />
        <circle cx="32" cy="11" r="1.2" fill="#B89768" />
        <circle cx="26.5" cy="7.5" r="1" fill="#B89768" />
        <circle cx="37.5" cy="7.5" r="1" fill="#B89768" />
      </svg>
      <span className="h-px w-14 bg-gradient-to-l from-transparent via-[#B89768]/75 to-[#B89768]" />
    </div>
  );
}

export function BotanicalCrest({ className = "" }: { className?: string }) {
  return (
    <div className={`flex justify-center ${className}`} aria-hidden="true">
      <svg
        width="54"
        height="34"
        viewBox="0 0 54 34"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <ellipse
          cx="27"
          cy="17"
          rx="21"
          ry="13"
          stroke="#B89768"
          strokeWidth="0.9"
          strokeDasharray="2 2"
        />
        <path
          d="M15 22C11 18 11 12 16 9C18 13 18 18 15 22Z"
          stroke="#556B57"
          strokeWidth="1"
          fill="#556B57"
          fillOpacity="0.15"
        />
        <path
          d="M39 22C43 18 43 12 38 9C36 13 36 18 39 22Z"
          stroke="#556B57"
          strokeWidth="1"
          fill="#556B57"
          fillOpacity="0.15"
        />
        <circle cx="27" cy="17" r="3.5" stroke="#C48B84" strokeWidth="1.1" fill="#C48B84" fillOpacity="0.24" />
        <circle cx="27" cy="17" r="1.2" fill="#B89768" />
      </svg>
    </div>
  );
}

export function CornerFiligree() {
  const cornerSvg = (
    <svg
      width="26"
      height="26"
      viewBox="0 0 26 26"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M2 24V7C2 4.2 4.2 2 7 2H24" stroke="#BFA37A" strokeWidth="1" />
      <path d="M6 19C6 11.8 11.8 6 19 6" stroke="#C48B84" strokeWidth="0.8" strokeOpacity="0.65" />
      <circle cx="7" cy="7" r="1.5" fill="#556B57" fillOpacity="0.7" />
    </svg>
  );

  return (
    <>
      <span className="pointer-events-none absolute left-2.5 top-2.5">{cornerSvg}</span>
      <span className="pointer-events-none absolute right-2.5 top-2.5 rotate-90">{cornerSvg}</span>
      <span className="pointer-events-none absolute bottom-2.5 right-2.5 rotate-180">{cornerSvg}</span>
      <span className="pointer-events-none absolute bottom-2.5 left-2.5 -rotate-90">{cornerSvg}</span>
    </>
  );
}
