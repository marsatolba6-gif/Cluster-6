"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import LibraryTools from "./LibraryTools";
import { date } from "./ui";
import "./photo-gallery.css";

const albumName = (photo) =>
  photo.albumDate ? photo.album + " · " + date(photo.albumDate) : photo.album;

export default function Gallery({ photos }) {
  const albums = new Map(photos.map((p) => [p.key, p]));
  return (
    <LibraryTools
      name="photos"
      items={photos}
      fields={(p) => [p.album, p.caption, p.alt, p.albumDate]}
      filter="Album"
      options={[
        ["", "All albums"],
        ...[...albums.values()].map((photo) => [photo.key, albumName(photo)]),
      ]}
      match={(p) => p.key}
    >
      {(rows) => {
        const groups = new Map();
        for (const photo of rows) {
          if (!groups.has(photo.key)) groups.set(photo.key, []);
          groups.get(photo.key).push(photo);
        }
        return [...groups.values()]
          .sort(
            (a, b) =>
              (b[0].albumDate || "").localeCompare(a[0].albumDate || "") ||
              a[0].album.localeCompare(b[0].album),
          )
          .map((images) => (
            <Album
              key={images[0].key}
              heading={albumName(images[0])}
              images={[...images].sort(
                (a, b) => Number(Boolean(b.cover)) - Number(Boolean(a.cover)),
              )}
            />
          ));
      }}
    </LibraryTools>
  );
}

function Album({ heading, images }) {
  const dialog = useRef(null);
  const swipe = useRef(null);
  const trigger = useRef(null);
  const [active, setActive] = useState(null);
  const index = images.findIndex((photo) => photo.id === active);
  const photo = images[index];
  function step(delta) {
    setActive(images[(index + delta + images.length) % images.length].id);
  }
  function pointerUp(event) {
    const from = swipe.current;
    swipe.current = null;
    if (!from) return;
    const x = event.clientX - from[0],
      y = event.clientY - from[1];
    if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y) * 1.4)
      step(x < 0 ? 1 : -1);
  }
  return (
    <section className="library-album">
      <h2>{heading}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 items-start">
        {images.map((photo, i) => (
          <button
            key={photo.id}
            className="text-left group"
            aria-haspopup="dialog"
            aria-label={
              "Open photo " +
              (i + 1) +
              " of " +
              images.length +
              ": " +
              photo.alt
            }
            onClick={(event) => {
              trigger.current = event.currentTarget;
              setActive(photo.id);
              dialog.current.showModal();
            }}
          >
            <span className="relative block aspect-[3/2]">
              <Image
                fill
                sizes="(min-width:1024px) 230px, (min-width:640px) 30vw, 44vw"
                src={photo.thumb}
                alt={photo.alt}
                unoptimized
                loading="lazy"
                className="object-cover"
              />
            </span>
            {photo.caption && (
              <span className="block py-2 text-sm truncate">
                {photo.caption}
              </span>
            )}
          </button>
        ))}
      </div>
      <dialog
        ref={dialog}
        className="photo-lightbox"
        aria-label={heading}
        onClose={() => {
          setActive(null);
          trigger.current?.focus();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            step(event.key === "ArrowRight" ? 1 : -1);
          }
        }}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="photo-lightbox-bar">
          <span className="label">{heading}</span>
          <button
            aria-label="Close photo"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        {photo && (
          <>
            <div
              className="photo-lightbox-image"
              onPointerDown={(event) => {
                if (
                  event.pointerType === "touch" ||
                  event.pointerType === "pen"
                ) {
                  swipe.current = [event.clientX, event.clientY];
                  event.currentTarget.setPointerCapture(event.pointerId);
                }
              }}
              onPointerUp={pointerUp}
              onPointerCancel={() => {
                swipe.current = null;
              }}
            >
              <Image
                key={photo.id}
                unoptimized
                src={photo.medium}
                width={1200}
                height={900}
                alt={photo.alt}
              />
            </div>
            <div className="photo-lightbox-bar">
              <div aria-live="polite">
                <small>
                  Photo {index + 1} of {images.length}
                  {photo.takenOn ? " · " + date(photo.takenOn) : ""}
                </small>
                {photo.caption && <p>{photo.caption}</p>}
              </div>
              <div className="photo-lightbox-actions">
                <a className="accent" href={photo.download} download>
                  Download ↓
                </a>
                {images.length > 1 && (
                  <>
                    <button
                      aria-label="Previous photo"
                      onClick={() => step(-1)}
                    >
                      <ChevronLeft />
                    </button>
                    <button aria-label="Next photo" onClick={() => step(1)}>
                      <ChevronRight />
                    </button>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
