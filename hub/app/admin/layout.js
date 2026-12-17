import "./admin.css";
export const metadata = {
  title: "Administration · Cluster 6",
  robots: { index: false, follow: false },
};
export default function AdminLayout({ children }) {
  return <div className="admin">{children}</div>;
}
