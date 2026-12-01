import { adminInput } from "@/components/admin/styles";

/** Radošo darbnīcu izvēle rezervācijai: atzīmē no saraksta (sadaļa "Darbnīcas") vai ieraksta citu */
export default function WorkshopPicker({ options, selected = [] }: { options: string[]; selected?: string[] }) {
  const all = [...new Set([...options, ...selected])];
  const other = selected.filter((s) => !options.includes(s));
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {all
          .filter((t) => options.includes(t))
          .map((t) => (
            <label
              key={t}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ring-line has-[:checked]:bg-ink has-[:checked]:text-white has-[:checked]:ring-ink"
            >
              <input type="checkbox" name="workshops" value={t} defaultChecked={selected.includes(t)} className="size-4 accent-brand" />
              {t}
            </label>
          ))}
      </div>
      <input name="workshops_other" defaultValue={other.join(", ")} placeholder="Cita darbnīca (ja nav sarakstā), atdalīt ar komatu" className={`${adminInput} mt-2 w-full`} />
    </div>
  );
}
