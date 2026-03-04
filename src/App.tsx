/**
 * App.tsx — SafeShift
 *
 * Top-level component. Currently a placeholder while game screens are built.
 * See docs/game-design.md for the full game loop this will eventually drive.
 */

export default function App() {
  return (
    <main style={styles.container}>
      <h1 style={styles.title}>SafeShift</h1>
      <p style={styles.tagline}>
        Papa&rsquo;s Pizzeria meets food safety certification.
      </p>
      <p style={styles.status}>Game coming soon.</p>
      <p style={styles.meta}>
        Free &amp; open source &mdash;{" "}
        <a
          href="https://github.com/paulgCleansheet/safe-shift"
          style={styles.link}
        >
          contribute on GitHub
        </a>
      </p>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1a1a2e",
    color: "#e8e8e8",
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    gap: "1rem",
    padding: "2rem",
    textAlign: "center",
  },
  title: {
    fontSize: "3rem",
    fontWeight: 700,
    margin: 0,
    color: "#6BA3BE",
  },
  tagline: {
    fontSize: "1.2rem",
    margin: 0,
    color: "#aaa",
    fontStyle: "italic",
  },
  status: {
    fontSize: "1rem",
    margin: 0,
    color: "#E8A838",
  },
  meta: {
    fontSize: "0.85rem",
    color: "#666",
    margin: 0,
  },
  link: {
    color: "#6BA3BE",
    textDecoration: "none",
  },
};
