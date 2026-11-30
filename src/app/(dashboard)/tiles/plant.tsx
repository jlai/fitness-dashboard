import { useEffect, useMemo, useRef } from "react";
import { SvgPlant, Genera } from "svg-plant";
import {
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from "@mui/material";
import {
  FormContainer,
  SelectElement,
  ToggleButtonGroupElement,
} from "react-hook-form-mui";
import dayjs from "dayjs";
import { CasinoOutlined } from "@mui/icons-material";
import { Chance } from "chance";

import { formatAsDate } from "@/api/datetime";
import { FormRow, FormRows } from "@/components/forms/form-row";

import { useSelectedDay } from "../state";

import { resolveTileGoalId } from "@/flex-goals/built-in";
import type { FlexGoal, FlexGoalStat } from "@/flex-goals/types";

import {
  FlexGoalsHelperText,
  useFlexGoalOptions,
  WithFlexGoalProgress,
} from "./flex-goal-progress";
import { RenderDialogContentProps, TileWithDialog } from "./tile-with-dialog";
import { useTileSettings } from "./tile";

type GenusID = keyof typeof Genera;
const GENUSES = Object.keys(Genera);

function SvgPlantWrapper({
  genusId,
  age,
  seed,
}: {
  genusId: GenusID | "random";
  age: number;
  seed: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const plantSvg = useMemo(() => {
    let genus;

    if (genusId === "random") {
      const randomGenusId = Chance(seed).pickone(GENUSES) as GenusID;
      genus = new Genera[randomGenusId](seed);
    } else {
      genus = new Genera[genusId](seed);
    }

    const plant = new SvgPlant(genus, {
      color: true,
      age,
    });

    return plant;
  }, [age, seed, genusId]);

  useEffect(() => {
    ref.current?.replaceChildren(plantSvg.svgElement);
  });

  return <div ref={ref} className="[&>svg]:mx-auto [&>svg]:max-h-full"></div>;
}

interface PlantSettings {
  /**
   * Flex Goal id. Older tiles store a basic daily goal ("steps", etc.),
   * which maps to the matching built-in Flex Goal.
   */
  goal: string;
  genus: GenusID | "random";
}

const DEFAULT_SETTINGS: PlantSettings = { goal: "steps", genus: "BushyPlant" };

const PLANT_GOAL_TEXT: Partial<Record<FlexGoalStat, string>> = {
  steps: "Meet your step goal to grow",
  "calories-out": "Burn calories to grow",
  "active-calories-burned": "Burn calories to grow",
  distance: "Go the distance to grow",
};

function plantGoalText(goal: FlexGoal) {
  return PLANT_GOAL_TEXT[goal.stat] ?? "Reach your goal to grow";
}

export default function PlantTileContent() {
  const day = useSelectedDay();
  const [settings] = useTileSettings<PlantSettings>(DEFAULT_SETTINGS);

  return (
    <TileWithDialog
      dialogProps={{ maxWidth: "lg" }}
      dialogComponent={PlantDialogContent}
    >
      <WithFlexGoalProgress goalId={resolveTileGoalId(settings.goal)} day={day}>
        {(progress, goal) => (
          <PlantView
            genusId={settings.genus}
            progress={progress ?? 0}
            text={goal ? plantGoalText(goal) : undefined}
            seed={formatAsDate(day)}
          />
        )}
      </WithFlexGoalProgress>
    </TileWithDialog>
  );
}

function PlantView({
  genusId,
  progress,
  text,
  seed,
}: {
  genusId: GenusID | "random";
  progress: number;
  text: string | undefined;
  seed: string;
}) {
  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex-1 min-h-0 text-center align-middle">
        {text && progress < 0.7 && (
          <Typography variant="subtitle1" component="div" className="m-8">
            {text}
          </Typography>
        )}
      </div>
      <div>
        <SvgPlantWrapper genusId={genusId} age={progress} seed={seed} />
      </div>
    </div>
  );
}

function GenusPreview({ genusId }: { genusId: GenusID }) {
  const today = dayjs();

  return (
    <div className="overflow-hidden size-[50px] md:size-[100px]">
      <SvgPlantWrapper genusId={genusId} age={0.7} seed={formatAsDate(today)} />
    </div>
  );
}

const GENUS_OPTIONS = [
  {
    id: "random",
    label: (
      <Stack
        direction="column"
        alignItems="center"
        justifyContent="center"
        gap={1}
        marginInline={2}
      >
        <CasinoOutlined fontSize="large" />
        Random
      </Stack>
    ),
  },
  {
    id: "BushyPlant",
    label: <GenusPreview genusId="BushyPlant" />,
  },
  {
    id: "DragonTree",
    label: <GenusPreview genusId="DragonTree" />,
  },
  {
    id: "Zamia",
    label: <GenusPreview genusId="Zamia" />,
  },
  {
    id: "Pilea",
    label: <GenusPreview genusId="Pilea" />,
  },
];

function PlantDialogContent(props: RenderDialogContentProps) {
  const [settings, saveSettings] =
    useTileSettings<PlantSettings>(DEFAULT_SETTINGS);
  const goalOptions = useFlexGoalOptions();
  const goalId = resolveTileGoalId(settings.goal);
  const defaultValues = {
    ...settings,
    goal: goalOptions.some((option) => option.id === goalId) ? goalId : "",
  };

  const handleSubmit = (values: PlantSettings) => {
    saveSettings(values);
    props.close();
  };

  return (
    <FormContainer defaultValues={defaultValues} onSuccess={handleSubmit}>
      <DialogTitle>Plant</DialogTitle>
      <DialogContent>
        <Typography>
          Powered by{" "}
          <a
            href="https://github.com/days-later/svg-plant"
            target="_blank"
            className="underline"
            rel="noopener noreferrer"
          >
            svg-plant
          </a>
        </Typography>
        <FormRows mt={4}>
          <FormRow>
            <SelectElement
              name="goal"
              label="Goal"
              options={goalOptions}
              helperText={<FlexGoalsHelperText />}
              fullWidth
            />
          </FormRow>
          <FormRow className="overflow-x-auto">
            <ToggleButtonGroupElement
              exclusive
              enforceAtLeastOneSelected
              name="genus"
              label="Genus"
              options={GENUS_OPTIONS}
              fullWidth
            />
          </FormRow>
        </FormRows>
      </DialogContent>
      <DialogActions>
        <Button onClick={props.close}>Cancel</Button>
        <Button type="submit">Save</Button>
      </DialogActions>
    </FormContainer>
  );
}
