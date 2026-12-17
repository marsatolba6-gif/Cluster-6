import "./admin.css";
import { pageMetadata } from "../../lib/site-metadata";
export const metadata = pageMetadata(
  "Administration",
  "Manage Cluster 6 Leadership Hub records.",
  "/admin",
);
export default function AdminLayout({ children }) {
  return <div className="admin">{children}</div>;
}
