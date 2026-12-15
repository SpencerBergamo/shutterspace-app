import { site } from "@/lib/site";

export function StoreButtons({ className }: { className?: string }) {
  return (
    <div className={className} style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
      <a className="btn btn-solid" href={site.stores.appStore}>
        Download for iPhone
      </a>
      <a className="btn btn-outline" href={site.stores.googlePlay}>
        Get it on Android
      </a>
    </div>
  );
}
