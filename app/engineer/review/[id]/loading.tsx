export default function Loading() {
  return (
    <div className="space-y-4">
      <div className="skel h-56" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[420px_1fr]">
        <div className="space-y-4">
          <div className="skel h-72" />
          <div className="skel h-64" />
        </div>
        <div className="skel h-[74vh]" />
      </div>
    </div>
  );
}
