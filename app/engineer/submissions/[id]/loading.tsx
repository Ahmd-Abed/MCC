export default function Loading() {
  return (
    <div className="space-y-5">
      <div className="skel h-32" />
      <div className="skel h-10 w-96" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="skel h-96 xl:col-span-2" />
        <div className="skel h-96" />
      </div>
    </div>
  );
}
