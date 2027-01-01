import React from "react";
import { SkeletonHandoff } from "@/components/MotionPrimitives";

export default function PortalLoading() {
  return (
    <div className="space-y-6 py-2">
      <div className="espresso-card rounded-3xl p-6 sm:p-8">
        <SkeletonHandoff lines={3} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="espresso-card rounded-2xl p-5">
          <SkeletonHandoff lines={3} />
        </div>
        <div className="espresso-card rounded-2xl p-5">
          <SkeletonHandoff lines={3} />
        </div>
        <div className="espresso-card rounded-2xl p-5">
          <SkeletonHandoff lines={3} />
        </div>
      </div>
    </div>
  );
}
