"use client";

import { CircleAlert, Crosshair, Layers, MapPinned, Wrench } from "lucide-react";
import type { FovReviewSummary, InstallationReviewSummary, RequiredAreaReviewSummary, ResolutionReviewSummary, RoomReviewSummary } from "@/lib/mcc";
import { cn } from "@/lib/util";

export function RoomReviewPanel({
  review,
  onCameraClick,
  className,
}: {
  review: RoomReviewSummary;
  onCameraClick: (elementId: string) => void;
  className?: string;
}) {
  if (review.cameras.length === 0) return null;

  return (
    <div className={cn("rounded-lg border border-amber-200 bg-amber-50/70 p-4", className)}>
      <div className="flex items-start gap-2.5">
        <CircleAlert className="mt-0.5 size-4.5 shrink-0 text-amber-600" />
        <div>
          <div className="text-xs font-bold text-amber-900">Room association review</div>
          <div className="mt-1 text-xs leading-5 text-amber-800">
            {review.cameras.length} of {review.totalCameras} cameras require manual review. {review.reliableCameras} cameras have reliable room associations.
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {review.cameras.map((camera) => (
          <button
            key={camera.cameraId}
            type="button"
            disabled={!camera.elementId}
            onClick={() => camera.elementId && onCameraClick(camera.elementId)}
            title={camera.elementId ? `Locate ${camera.cameraId} on the drawing` : camera.message}
            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 font-mono text-[10px] font-bold text-amber-800 transition hover:border-amber-500 hover:bg-amber-100 disabled:cursor-default disabled:opacity-60"
          >
            {camera.cameraId}
            {camera.elementId && <Crosshair className="size-3" />}
          </button>
        ))}
      </div>
      <div className="mt-3 text-[11px] leading-4 text-amber-800">
        Multiple or distant room candidates prevented a reliable camera-room assignment. Select a camera to review it on the drawing.
      </div>
    </div>
  );
}

export function RequiredAreaReviewPanel({
  review,
  onRoomClick,
  className,
}: {
  review: RequiredAreaReviewSummary;
  onRoomClick: (elementId: string) => void;
  className?: string;
}) {
  if (review.rooms.length === 0) return null;

  return (
    <div className={cn("rounded-lg border border-amber-200 bg-amber-50/70 p-4", className)}>
      <div className="flex items-start gap-2.5">
        <MapPinned className="mt-0.5 size-4.5 shrink-0 text-amber-600" />
        <div>
          <div className="text-xs font-bold text-amber-900">Required-area coverage review</div>
          <div className="mt-1 text-xs leading-5 text-amber-800">
            {review.coveredAreas} of {review.totalRequiredAreas} MCC-required locations have confirmed camera coverage. {review.rooms.length} {review.rooms.length === 1 ? "location has" : "locations have"} no confirmed camera coverage.
          </div>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {review.rooms.map((room, index) => (
            <button
              key={`${room.pageNumber}-${room.roomNumber ?? room.roomName}-${index}`}
              type="button"
              disabled={!room.elementId}
              onClick={() => room.elementId && onRoomClick(room.elementId)}
              className="block w-full rounded-md border border-amber-300 bg-white p-3 text-left text-amber-900 transition hover:border-amber-500 hover:bg-amber-100 disabled:cursor-default disabled:opacity-70"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold">
                    {room.roomNumber ? `${room.roomNumber} · ` : ""}{room.roomName}
                  </div>
                  <div className="mt-1 text-[11px] leading-4 text-amber-800">
                    No camera FOV is confirmed for this required location.
                  </div>
                  <div className="mt-1 text-[10px] text-amber-700">MCC requirement: {room.requirement}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded-full bg-amber-100 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-amber-800">
                    No confirmed coverage
                  </span>
                  {room.elementId && <Crosshair className="size-3.5" />}
                </div>
              </div>
            </button>
        ))}
      </div>
      <div className="mt-3 text-[11px] leading-4 text-amber-800">
        Select a location to review it on the drawing. For entrance requirements, coverage applies to the doorway and does not require a camera inside the room.
      </div>
    </div>
  );
}

export function InstallationReviewPanel({
  review,
  onCameraClick,
  className,
}: {
  review: InstallationReviewSummary;
  onCameraClick: (elementId: string) => void;
  className?: string;
}) {
  if (review.cameras.length === 0) return null;

  return (
    <div className={cn("rounded-lg border border-amber-200 bg-amber-50/70 p-4", className)}>
      <div className="flex items-start gap-2.5">
        <Wrench className="mt-0.5 size-4.5 shrink-0 text-amber-600" />
        <div>
          <div className="text-xs font-bold text-amber-900">Camera installation details review</div>
          <div className="mt-1 text-xs leading-5 text-amber-800">
            {review.cameras.length} of {review.totalCameras} cameras require manual review. {review.completeCameras} cameras have complete, reliable installation details.
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {review.cameras.map((camera) => (
          <button
            key={camera.cameraId}
            type="button"
            disabled={!camera.elementId}
            onClick={() => camera.elementId && onCameraClick(camera.elementId)}
            title={camera.messages.join(" ")}
            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 font-mono text-[10px] font-bold text-amber-800 transition hover:border-amber-500 hover:bg-amber-100 disabled:cursor-default disabled:opacity-60"
          >
            {camera.cameraId}
            {camera.elementId && <Crosshair className="size-3" />}
          </button>
        ))}
      </div>
      <div className="mt-3 text-[11px] leading-4 text-amber-800">
        Review the camera ID, resolution, mounting height, and technical-detail association. Select a camera to locate it on the drawing.
      </div>
    </div>
  );
}

export function ResolutionReviewPanel({
  review,
  onCameraClick,
  className,
}: {
  review: ResolutionReviewSummary;
  onCameraClick: (elementId: string) => void;
  className?: string;
}) {
  if (review.cameras.length === 0) return null;
  const hasFailure = review.cameras.some((camera) => camera.status === "BELOW_MINIMUM");

  return (
    <div className={cn("rounded-lg border p-4", hasFailure ? "border-red-200 bg-red-50/70" : "border-amber-200 bg-amber-50/70", className)}>
      <div className="flex items-start gap-2.5">
        <CircleAlert className={cn("mt-0.5 size-4.5 shrink-0", hasFailure ? "text-red-600" : "text-amber-600")} />
        <div>
          <div className={cn("text-xs font-bold", hasFailure ? "text-red-900" : "text-amber-900")}>Minimum resolution review</div>
          <div className={cn("mt-1 text-xs leading-5", hasFailure ? "text-red-800" : "text-amber-800")}>
            {review.passingCameras} of {review.totalCameras} cameras have confirmed resolution of at least 1920×1080. {review.cameras.length} require attention.
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {review.cameras.map((camera) => (
          <button
            key={camera.cameraId}
            type="button"
            disabled={!camera.elementId}
            onClick={() => camera.elementId && onCameraClick(camera.elementId)}
            title={camera.messages.join(" ")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md border bg-white px-2 py-1 font-mono text-[10px] font-bold transition disabled:cursor-default disabled:opacity-60",
              camera.status === "BELOW_MINIMUM" ? "border-red-300 text-red-800 hover:border-red-500 hover:bg-red-100" : "border-amber-300 text-amber-800 hover:border-amber-500 hover:bg-amber-100"
            )}
          >
            {camera.cameraId} · {camera.resolution ?? "Missing"}
            {camera.elementId && <Crosshair className="size-3" />}
          </button>
        ))}
      </div>
      <div className={cn("mt-3 text-[11px] leading-4", hasFailure ? "text-red-800" : "text-amber-800")}>
        Cameras below 1920×1080 fail this rule. Missing or uncertain values require manual evidence review.
      </div>
    </div>
  );
}

export function FovReviewPanel({
  review,
  onCameraClick,
  className,
}: {
  review: FovReviewSummary;
  onCameraClick: (elementId: string) => void;
  className?: string;
}) {
  if (review.cameras.length === 0) return null;

  return (
    <div className={cn("rounded-lg border border-amber-200 bg-amber-50/70 p-4", className)}>
      <div className="flex items-start gap-2.5">
        <Layers className="mt-0.5 size-4.5 shrink-0 text-amber-600" />
        <div>
          <div className="text-xs font-bold text-amber-900">FOV coverage colour review</div>
          <div className="mt-1 text-xs leading-5 text-amber-800">
            {review.confirmedCameras} of {review.totalCameras} cameras have a recognised FOV colour category. {review.cameras.length} require attention.
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {review.cameras.map((camera) => (
          <button
            key={camera.cameraId}
            type="button"
            disabled={!camera.elementId}
            onClick={() => camera.elementId && onCameraClick(camera.elementId)}
            title={camera.message}
            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 font-mono text-[10px] font-bold text-amber-800 transition hover:border-amber-500 hover:bg-amber-100 disabled:cursor-default disabled:opacity-60"
          >
            {camera.cameraId} · {camera.coverageType}
            {camera.elementId && <Crosshair className="size-3" />}
          </button>
        ))}
      </div>
      <div className="mt-3 text-[11px] leading-4 text-amber-800">
        Expected categories are Identification (red), Recognition (green), Detection (blue), or Client Requirement. Select a camera to locate it on the drawing.
      </div>
    </div>
  );
}
