import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid,
} from "recharts";

interface ResourceData {
  name: string;
  stock: number;
}

export default function ResourceStockChart({ data }: { data: ResourceData[] }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} barSize={44} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
        <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} tickFormatter={(v: string) => (v.length > 9 ? `${v.slice(0, 8)}…` : v)} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip />
        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
        <Bar dataKey="stock" name="Stock" fill="var(--chart-1)" radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {data.map((entry, i) => (
            <Cell
              key={i}
              fill={
                entry.stock === 0
                  ? "var(--chart-danger)"
                  : entry.stock < 50
                    ? "var(--chart-3)"
                    : "var(--chart-1)"
              }
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
