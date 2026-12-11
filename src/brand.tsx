type Variant = "lockup" | "wordmark" | "mark"

const sources: Record<Variant, string> = {
  lockup: "/brand/lockup.png",
  wordmark: "/brand/wordmark.png",
  mark: "/brand/mark.png",
}

export function BrandLogo({ variant = "lockup" }: { variant?: Variant }) {
  return (
    <img
      className={`logo logo-${variant}`}
      src={sources[variant]}
      alt="Web Corporation. Beyond IT"
    />
  )
}
