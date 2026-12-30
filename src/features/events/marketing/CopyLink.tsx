import { Btn } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { copy } from "../lib";

/** A link in full, with the button that takes it. */
export const CopyLink = ({
  shown,
  link,
  label = "Copy",
}: {
  shown: string;
  link: string;
  label?: string;
}) => (
  <div className="mk-link">
    <span>{shown}</span>
    <Btn
      small
      kind="white"
      onClick={() =>
        void copy(link).then((ok) =>
          toast(
            ok ? "Link copied" : "Couldn’t copy. Press and hold it instead",
          ),
        )
      }
    >
      {label}
    </Btn>
  </div>
);
