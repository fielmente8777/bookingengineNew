"use client";

/** Design screen 11 · Room details. */
import { useState } from "react";
import type { RoomType } from "@/types/engine";
import { useT } from "@/i18n/I18nProvider";
import { Overlay, Card, CardTitle } from "../ui/Surface";
import { Button } from "../ui/Button";
import { Icon, amenityIcon } from "../ui/Icon";
import { Photo } from "./Photo";
import { GalleryOverlay } from "./GalleryOverlay";

export function roomSpecs(room: RoomType, long = false): string {
  return [room.sizeSqm ? `${room.sizeSqm} m²` : null, room.beds, long ? `Maximum ${room.maxOccupancy} guests` : `Up to ${room.maxOccupancy} guests`]
    .filter(Boolean)
    .join(" · ");
}

export function RoomDetailsOverlay({ room, onClose, onChooseRate }: { room: RoomType; onClose: () => void; onChooseRate?: () => void }) {
  const t = useT();
  const [gallery, setGallery] = useState(false);
  return (
    <>
      <Overlay
        open={!gallery}
        onClose={onClose}
        title={t("Room details")}
        footer={onChooseRate ? <Button size="lg" block onClick={onChooseRate}>{t("Choose a rate")}</Button> : undefined}
      >
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Photo photo={room.photos[0]} alt={room.name} className="aspect-[3/2]" sizes="(min-width: 640px) 372px, 100vw" priority />
            <Photo photo={room.photos[1]} alt={`${room.name}, another view`} className="hidden aspect-[3/2] sm:block" sizes="372px" />
          </div>
          {room.photos.length > 0 ? (
            <div>
              <Button variant="soft" size="sm" icon="images" onClick={() => setGallery(true)}>
                {t("View all room photos")}
              </Button>
            </div>
          ) : null}
          <div className="flex flex-col gap-3">
            <h2 className="text-2xl font-semibold text-title">{room.name}</h2>
            <p className="text-[15px] text-body">{roomSpecs(room, true)}</p>
          </div>
          {room.amenities.length ? (
            <Card>
              <CardTitle as="h3" className="mb-4 sm:text-xl">
                {t("Everything for a comfortable stay")}
              </CardTitle>
              <ul className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                {room.amenities.flat().map((a) => (
                  <li key={a} className="flex items-center gap-3 text-[15px] text-body">
                    <Icon name={amenityIcon(a)} className="text-link" />
                    {a}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          {room.description || room.policyNote ? (
            <Card>
              <CardTitle as="h3" className="mb-3 sm:text-xl">
                {t("Before you book")}
              </CardTitle>
              {room.description ? <p className="text-[15px] leading-relaxed text-body">{room.description}</p> : null}
              {room.policyNote ? <p className="mt-3 text-[13px] text-muted">{room.policyNote}</p> : null}
            </Card>
          ) : null}
          {onChooseRate ? (
            <Button size="lg" block onClick={onChooseRate} className="hidden sm:inline-flex">
              {t("Choose a rate")}
            </Button>
          ) : null}
        </div>
      </Overlay>
      {gallery ? <GalleryOverlay open onClose={() => setGallery(false)} photos={room.photos} title={room.name} /> : null}
    </>
  );
}
