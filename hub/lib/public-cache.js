import "server-only";
import { revalidateTag } from "next/cache";

export const publicDataTag = "cluster6:public-data";

export function expirePublicData() {
  revalidateTag(publicDataTag, { expire: 0 });
}
