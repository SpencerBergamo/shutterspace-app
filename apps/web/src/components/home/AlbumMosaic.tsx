import styles from "./AlbumMosaic.module.css";

/**
 * Illustration of one shared album filling up: each tile is a "photo"
 * tinted by whoever added it. No real photos, so nothing to license.
 */
const people = [
  { initial: "M", name: "Maya", tone: "teal" },
  { initial: "J", name: "Jordan", tone: "orange" },
  { initial: "A", name: "Ari", tone: "magenta" },
] as const;

type Tone = (typeof people)[number]["tone"];

const tiles: { tone: Tone; scene: "lake" | "sun" | "hill" | "night"; tall?: boolean }[] = [
  { tone: "teal", scene: "lake", tall: true },
  { tone: "orange", scene: "sun" },
  { tone: "magenta", scene: "night" },
  { tone: "orange", scene: "hill" },
  { tone: "teal", scene: "sun" },
  { tone: "magenta", scene: "lake", tall: true },
  { tone: "teal", scene: "night" },
  { tone: "orange", scene: "lake" },
  { tone: "magenta", scene: "hill" },
  { tone: "teal", scene: "hill" },
];

export function AlbumMosaic() {
  return (
    <figure className={styles.album} aria-label="Example album: Lake weekend, with photos from Maya, Jordan, and Ari">
      <div className={styles.head} aria-hidden="true">
        <div>
          <p className={styles.title}>Lake weekend</p>
          <p className={styles.meta}>June 13 to 15</p>
        </div>
        <ul className={styles.roster}>
          {people.map((person) => (
            <li key={person.initial} className={styles[person.tone]}>
              {person.initial}
            </li>
          ))}
        </ul>
      </div>

      <ul className={styles.grid} aria-hidden="true">
        {tiles.map((tile, index) => (
          <li
            key={index}
            className={`${styles.tile} ${styles[tile.tone]} ${styles[tile.scene]} ${tile.tall ? styles.tall : ""}`}
            style={{ animationDelay: `${300 + index * 110}ms` }}
          >
            <span className={styles.badge}>
              {people.find((p) => p.tone === tile.tone)?.initial}
            </span>
          </li>
        ))}
      </ul>

      <figcaption className={styles.caption}>
        {tiles.length} photos from {people.length} people, in one album
      </figcaption>
    </figure>
  );
}
