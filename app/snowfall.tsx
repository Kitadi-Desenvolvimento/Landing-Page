const flakes = Array.from({ length: 32 }, (_, index) => ({
  left: `${(index * 37) % 100}%`,
  size: `${3 + ((index * 5) % 4)}px`,
  duration: `${10 + ((index * 7) % 9)}s`,
  delay: `${-((index * 13) % 18)}s`,
  opacity: 0.4 + ((index * 11) % 50) / 100,
}));

export default function Snowfall() {
  return (
    <div aria-hidden="true" className="snowfall">
      {flakes.map((flake, index) => (
        <span
          className="snowfall-flake"
          key={index}
          style={{
            left: flake.left,
            width: flake.size,
            height: flake.size,
            animationDuration: flake.duration,
            animationDelay: flake.delay,
            opacity: flake.opacity,
          }}
        />
      ))}
    </div>
  );
}
