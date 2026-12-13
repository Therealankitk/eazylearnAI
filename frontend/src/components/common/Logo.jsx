const sizes = {
  sm: 'text-[22px]',
  md: 'text-[28px]',
  lg: 'text-4xl sm:text-5xl',
};

export default function Logo({ size = 'md', className = '' }) {
  return (
    <span className={`logo-word inline-flex items-baseline ${sizes[size]} ${className}`} aria-label="EazyLearn AI">
      <span className="text-ink">eazylearn</span>
      <span className="logo-ai ml-[0.22em]">AI</span>
    </span>
  );
}
