"use client";
import Image from "next/image";
import { useRef, useState } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import LibraryTools from "./LibraryTools";

export default function Gallery({ photos }) {
  const albums = [...new Set(photos.map((p) => p.album))];
  return (
    <LibraryTools
      name="photos"
      items={photos}
      fields={(p) => [p.album, p.caption, p.alt]}
      filter="Event"
      options={[["", "All events"], ...albums.map((a) => [a, a])]}
      match={(p) => p.album}
    >
      {(rows) =>
        [...new Set(rows.map((p) => p.album))].map((album) => (
          <Album
            key={album}
            album={album}
            images={rows.filter((p) => p.album === album)}
          />
        ))
      }
    </LibraryTools>
  );
}
function Album({ album, images }) {
  const dialog = useRef(null);
  const [index, setIndex] = useState(null);
  const photo = images[index];
  function step(delta) {
    setIndex((i) => (i + delta + images.length) % images.length);
  }
  return (
    <section className="library-album">
      <h2>{album}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 items-start">
        {images.map((p, i) => (
          <button
            key={p.src}
            className="text-left group"
            aria-haspopup="dialog"
            onClick={() => {
              setIndex(i);
              dialog.current.showModal();
            }}
          >
            <span className="relative block aspect-[3/2]">
              <Image
                fill
                sizes="(min-width:1024px) 230px, (min-width:640px) 30vw, 44vw"
                src={p.src}
                alt={p.alt}
                className="object-cover"
              />
            </span>
            <span className="block py-2 text-sm truncate">
              {p.caption || p.alt}
            </span>
          </button>
        ))}
      </div>
      <dialog
        ref={dialog}
        aria-label={album}
        onClose={() => setIndex(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="flex items-center justify-between">
          <span className="label">{album}</span>
          <button
            aria-label="Close photo"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        {photo && (
          <>
            <Image
              className="object-contain w-full max-h-[70dvh]"
              src={photo.src}
              width={1440}
              height={960}
              alt={photo.alt}
            />
            <div className="flex items-center gap-2 py-2">
              <div className="mr-auto" aria-live="polite">
                <small>
                  Photo {index + 1} of {images.length} shown
                </small>
                <div>{photo.caption || photo.alt}</div>
              </div>
              {images.length > 1 && (
                <>
                  <button aria-label="Previous photo" onClick={() => step(-1)}>
                    <ChevronLeft />
                  </button>
                  <button aria-label="Next photo" onClick={() => step(1)}>
                    <ChevronRight />
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
