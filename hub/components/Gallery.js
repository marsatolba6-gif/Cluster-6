"use client";
import Image from "next/image";
import { useRef, useState } from "react";
import { X } from "lucide-react";
import photos from "../data/photos";
export default function Gallery() {
  const [photo, set] = useState(null),
    dialog = useRef();
  return (
    <>
      {[...new Set(photos.map((p) => p.album))].map((album) => (
        <section key={album} className="mb-8">
          <h2 className="mb-4">{album}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {photos
              .filter((p) => p.album === album)
              .map((p) => (
                <button
                  key={p.src}
                  className="panel text-left overflow-hidden group"
                  onClick={() => {
                    set(p);
                    dialog.current.showModal();
                  }}
                >
                  <span className="relative block aspect-[3/2] overflow-hidden">
                    <Image
                      fill
                      sizes="(min-width:1024px) 370px, (min-width:640px) 50vw, 100vw"
                      src={p.src}
                      alt={p.alt}
                      className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105"
                    />
                  </span>
                  <span className="block p-4">{p.caption}</span>
                </button>
              ))}
          </div>
        </section>
      ))}
      <dialog
        aria-label="Enlarged photo"
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="flex items-center justify-between p-4">
          {photo?.caption}
          <button
            className="p-2"
            aria-label="Close photo"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        {photo && (
          <Image
            className="object-contain w-full max-h-[75dvh]"
            src={photo.src}
            width={1440}
            height={960}
            alt={photo.alt}
          />
        )}
      </dialog>
    </>
  );
}
