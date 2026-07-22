export default function Loading() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skel h-28" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="skel h-80 xl:col-span-2" />
        <div className="skel h-80" />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="skel h-64" />
        <div className="skel h-64" />
        <div className="skel h-64" />
      </div>
    </div>
  );
}
