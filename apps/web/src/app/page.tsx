import Link from "next/link";
import { AlbumMosaic } from "@/components/home/AlbumMosaic";
import { StoreButtons } from "@/components/StoreButtons";
import styles from "./home.module.css";

const steps = [
  {
    title: "Make an album",
    body: "Name it after the occasion. Add dates and a place if it's an event, and the album stays open for uploads for a week after it ends.",
  },
  {
    title: "Invite the people who were there",
    body: "Share a link or a QR code, or add friends straight from the app.",
  },
  {
    title: "Everyone adds their shots",
    body: "Photos and videos from every phone land in the same album. Everyone can browse, like, and comment on them together.",
  },
];

const roles = [
  { task: "Add photos and videos", member: true, moderator: true, host: true },
  { task: "Like and comment", member: true, moderator: true, host: true },
  { task: "Remove other people's photos", member: false, moderator: true, host: true },
  { task: "Edit album name, dates, and place", member: false, moderator: true, host: true },
  { task: "Delete the album", member: false, moderator: false, host: true },
];

const occasions = [
  {
    title: "Weddings",
    tone: "teal",
    body: "Put a QR code on the tables. By the end of the night you have the candid shots the photographer missed, from every guest who took one.",
  },
  {
    title: "Trips",
    tone: "orange",
    body: "One album for the whole group, with the dates and place attached. No more asking who has the sunset photo three weeks later.",
  },
  {
    title: "Everyday",
    tone: "magenta",
    body: "Not everything is an event. Keep a running album with family or roommates and add to it whenever something's worth sharing.",
  },
] as const;

function Check({ yes }: { yes: boolean }) {
  return yes ? (
    <span className={styles.yes}>
      <span aria-hidden="true">✓</span>
      <span className="sr-only">Yes</span>
    </span>
  ) : (
    <span className={styles.no}>
      <span aria-hidden="true">–</span>
      <span className="sr-only">No</span>
    </span>
  );
}

export default function HomePage() {
  return (
    <>
      <section className={styles.hero}>
        <div className={`container ${styles.heroGrid}`}>
          <div className={styles.heroCopy}>
            <h1>Every photo from the day, in one album.</h1>
            <p className={styles.lede}>
              Make a Shutterspace album for a wedding, a trip, or a Friday
              night. Everyone you invite adds what they shot, so nobody has to
              chase pictures afterward.
            </p>
            <StoreButtons />
            <p className={styles.note}>Free to use, with no storage limit.</p>
          </div>
          <div className={styles.heroArt}>
            <AlbumMosaic />
          </div>
        </div>
      </section>

      <section id="how-it-works" className={styles.section} aria-labelledby="how-heading">
        <div className="container">
          <h2 id="how-heading" className={styles.heading}>
            How it works
          </h2>
          <ol className={styles.steps}>
            {steps.map((step) => (
              <li key={step.title}>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={`${styles.section} ${styles.band}`} aria-labelledby="roles-heading">
        <div className={`container ${styles.split}`}>
          <div className={styles.splitCopy}>
            <h2 id="roles-heading" className={styles.heading}>
              Everyone can add. Not everyone can delete.
            </h2>
            <p>
              Each album has one host: the person who made it. Moderators
              help the host keep things tidy, and everyone else is a member
              who looks after their own uploads.
            </p>
            <p>
              Members can always delete their own photos and videos. Only the
              host can delete the whole album.
            </p>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.roles}>
              <caption className="sr-only">What each role can do in an album</caption>
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Action</span>
                  </th>
                  <th scope="col">Member</th>
                  <th scope="col">Moderator</th>
                  <th scope="col">Host</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((row) => (
                  <tr key={row.task}>
                    <th scope="row">{row.task}</th>
                    <td>
                      <Check yes={row.member} />
                    </td>
                    <td>
                      <Check yes={row.moderator} />
                    </td>
                    <td>
                      <Check yes={row.host} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={styles.tableNote}>
              Moderators can&apos;t remove anything the host has posted.
            </p>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="occasions-heading">
        <div className="container">
          <h2 id="occasions-heading" className={styles.heading}>
            For the big days and the ordinary ones
          </h2>
          <div className={styles.occasions}>
            {occasions.map((item) => (
              <article key={item.title} className={styles[item.tone]}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.private}`} aria-labelledby="private-heading">
        <div className={`container ${styles.privateInner}`}>
          <h2 id="private-heading" className={styles.heading}>
            Shared with your people, not the internet
          </h2>
          <ul className={styles.facts}>
            <li>
              <h3>No public feed</h3>
              <p>Albums are only shared by invite. There&apos;s nothing to scroll and no strangers.</p>
            </li>
            <li>
              <h3>Nobody can look you up</h3>
              <p>There&apos;s no search by name. Friends connect through a link you choose to send.</p>
            </li>
            <li>
              <h3>Your photos stay yours</h3>
              <p>
                You keep ownership of everything you upload, and you can delete
                your own photos and videos whenever you like.{" "}
                <Link href="/privacy">Read the privacy policy</Link>.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section id="download" className={styles.download} aria-labelledby="download-heading">
        <div className="container">
          <h2 id="download-heading">Start an album before your next plans.</h2>
          <p>Shutterspace is free on iPhone and Android.</p>
          <StoreButtons className={styles.downloadButtons} />
        </div>
      </section>
    </>
  );
}
