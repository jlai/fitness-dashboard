import {
  TableRow,
  TableCell,
  FormControlLabel,
  Checkbox,
  Typography,
  Popper,
  Chip,
  styled,
  Toolbar,
  IconButton,
  Box,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { useAtomValue, useSetAtom } from "jotai";
import { usePopupState, bindPopper } from "material-ui-popup-state/hooks";
import { useCallback, ChangeEvent, MouseEvent } from "react";
import { ArticleOutlined, EditOutlined as EditIcon } from "@mui/icons-material";

import { formatFoodName } from "@/utils/other-formats";
import { NumberFormats } from "@/utils/number-formats";
import { isDataPointFromThisApp } from "@/api/datapoints";
import {
  FoodLogSummary,
  NutritionLogDataPoint,
  NutritionLogsResult,
  NutritionMacroGoals,
  foodFromNutritionLog,
  mapNutritionLogMealType,
  getDataPointIdFromName,
  nutritionLogMacros,
  nutritionLogServingUnit,
} from "@/api/nutrition";
import {
  foodLogShowCopyIndividualButtonAtom,
  foodLogTotalsPositionAtom,
  foodLogGoalsPositionAtom,
  macroGoalsAtom,
} from "@/storage/settings";
import NutritionPopover, {
  nutritionPopoverFoodAtom,
} from "@/components/nutrition/label/nutrition-popover";

import { selectedFoodLogsAtom, updateSelectedFoodLogAtom } from "../atoms";
import { MealTypeSummary } from "../summarize-day";

import { EditServingSize } from "./edit-serving-size";
import { FoodLogSourceButton } from "./food-log-source";

const NUTRIENT_FORMAT = NumberFormats.FRACTION_DIGITS_1;
const NUTRIENT_PROPS = ["carbs", "fat", "fiber", "protein", "sodium"];

const FlatChip = styled(Chip)(() => ({
  borderRadius: 0,
  fontWeight: 400,
  fontSize: "1rem",
  lineHeight: 1.5,
  backgroundColor: "transparent",
  "&:hover": {
    backgroundColor: "transparent",
    paddingLeft: 0,
    "& .MuiChip-icon": {
      display: "block",
    },
    "& .MuiChip-label": {
      paddingLeft: "6px",
    },
  },
  "& .MuiChip-label": {
    paddingLeft: "24px",
    paddingRight: 0,
  },
  "& .MuiChip-icon": { display: "none" },
}));

function formatNutrientPropValue(
  nutritionalValues: object | undefined,
  prop: string,
) {
  const value = ((nutritionalValues ?? {}) as Record<string, unknown>)[prop];

  if (typeof value === "number") {
    return NUTRIENT_FORMAT.format(value);
  }

  return undefined;
}

async function copyTextToClipboard(e: MouseEvent) {
  if ("clipboard" in navigator) {
    const element = e.target as Element;

    if (element && element.textContent) {
      return await navigator.clipboard.writeText(element.textContent || "");
    }
  }
}

export function FoodLogTableHeaderRows() {
  return (
    <>
      <TableRow>
        <TableCell className="">Food</TableCell>
        <TableCell className="">Amount</TableCell>
        <TableCell className="text-end">Calories</TableCell>
        <TableCell className="text-end">Carbs (g)</TableCell>
        <TableCell className="text-end">Fat (g)</TableCell>
        <TableCell className="text-end">Fiber (g)</TableCell>
        <TableCell className="text-end">Protein (g)</TableCell>
        <TableCell className="text-end">Sodium (mg)</TableCell>
      </TableRow>
    </>
  );
}

function FoodLogRow({ foodLog }: { foodLog: NutritionLogDataPoint }) {
  const { nutritionLog } = foodLog;
  const isOwned = isDataPointFromThisApp(foodLog);
  const canEditServing = isOwned && !!nutritionLog.food;
  const name = nutritionLog.foodDisplayName ?? "";
  const amount = nutritionLog.serving?.amount ?? 1;
  const unit = nutritionLogServingUnit(nutritionLog);
  const nutritionalValues = nutritionLogMacros(nutritionLog);
  const calories = nutritionalValues.calories ?? 0;

  const selectedFoodLogs = useAtomValue(selectedFoodLogsAtom);
  const updateSelectedFoodLog = useSetAtom(updateSelectedFoodLogAtom);
  const setFood = useSetAtom(nutritionPopoverFoodAtom);
  const macroGoals = useAtomValue(macroGoalsAtom);
  const nutritionPopupState = usePopupState({
    popupId: "show-nutrition-facts-popup",
    variant: "popper",
  });
  const editPopupState = usePopupState({
    variant: "popper",
    popupId: "edit-food-serving-popup",
  });

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      updateSelectedFoodLog(foodLog, event.target.checked);
    },
    [foodLog, updateSelectedFoodLog],
  );
  return (
    <TableRow key={foodLog.name}>
      <TableCell>
        <div className="group flex flex-row items-center">
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={selectedFoodLogs.has(foodLog)}
                onChange={handleChange}
              />
            }
            label={formatFoodName(name)}
          />
          <FoodLogSourceButton foodLog={foodLog} />
        </div>
      </TableCell>
      <TableCell className="group min-w-max">
        <Box className="flex flex-row items-center">
          <Typography
            variant="body1"
            sx={{
              backgroundColor: editPopupState.isOpen
                ? "rgb(252, 232, 3, 0.2)"
                : undefined,
            }}
          >
            {amount} {amount === 1 ? unit?.name : unit?.plural}
          </Typography>
          <Toolbar className="invisible group-hover:visible p-1 max-h-3 min-h-2">
            <span
              title={
                !nutritionLog.food
                  ? "Serving size cannot be edited for custom food logs."
                  : isOwned
                    ? undefined
                    : "Only foods logged by this app can be edited."
              }
            >
              <IconButton
                size="small"
                className="text-slate-500"
                title={canEditServing ? "Edit serving" : undefined}
                disabled={!canEditServing}
                onClick={editPopupState.open}
              >
                <EditIcon />
              </IconButton>
            </span>
            <IconButton
              size="small"
              className="text-slate-500"
              title="Nutrition facts"
              onClick={(event) => {
                if (nutritionPopupState.isOpen) {
                  nutritionPopupState.close();
                  return;
                }
                setFood({
                  // display the info for the default serving if CTRL or ALT is pressed
                  nutritionLog:
                    event.ctrlKey || event.altKey ? null : nutritionLog,
                  foodId: getDataPointIdFromName(nutritionLog.food),
                  ...(!nutritionLog.food
                    ? { food: foodFromNutritionLog(nutritionLog) }
                    : {}),
                });
                nutritionPopupState.open(event);
              }}
            >
              <ArticleOutlined />
            </IconButton>
          </Toolbar>
        </Box>
        <NutritionPopover
          macroGoals={macroGoals}
          popupState={nutritionPopupState}
          placement="top"
          offset={[0, 5]}
        />
        {canEditServing && (
          <Popper {...bindPopper(editPopupState)}>
            <EditServingSize
              foodLog={foodLog}
              closePopover={editPopupState.close}
            />
          </Popper>
        )}
      </TableCell>
      <TableCell className="text-end">
        {NUTRIENT_FORMAT.format(calories)}
      </TableCell>
      {NUTRIENT_PROPS.some(
        (prop) =>
          (nutritionalValues as Record<string, number | undefined>)[prop] !=
          null,
      ) ? (
        NUTRIENT_PROPS.map((prop) => (
          <TableCell key={prop} className="text-end">
            {formatNutrientPropValue(nutritionalValues, prop)}
          </TableCell>
        ))
      ) : (
        <TableCell
          colSpan={NUTRIENT_PROPS.length}
          className="text-center"
        ></TableCell>
      )}
    </TableRow>
  );
}

/**
 * Display a meal type (e.g. Anytime, Breakfast, etc) and the food logs associated with it.
 */
export function MealTypeRows({ summary }: { summary: MealTypeSummary }) {
  const updateSelectedFoodLog = useSetAtom(updateSelectedFoodLogAtom);
  const showCopyIndividual = useAtomValue(foodLogShowCopyIndividualButtonAtom);

  const handleChange = function (
    foods: NutritionLogDataPoint[],
    checked: boolean,
  ) {
    foods.map((foodLog) => updateSelectedFoodLog(foodLog, checked));
  };
  const selectedFoodLogs = useAtomValue(selectedFoodLogsAtom);
  const isTotal = summary.id === "total";
  const displayedFoods = isTotal ? [] : summary.foods;
  const checked =
    selectedFoodLogs.filter(
      (foodLog) =>
        mapNutritionLogMealType(foodLog.nutritionLog.mealType) === summary.id ||
        isTotal,
    ).size > 0;
  const indeterminate =
    checked && !summary.foods.every((foodLog) => selectedFoodLogs.has(foodLog));
  const title = !checked || indeterminate ? "Select all" : "Select none";

  return (
    <>
      <TableRow
        sx={{
          bgcolor: (theme) =>
            theme.palette.mode === "dark"
              ? "rgba(255, 255, 255, 0.08)"
              : "#f1f5f9",
        }}
      >
        <TableCell>
          <div className="flex flex-row items-center">
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={checked}
                  indeterminate={indeterminate}
                  onChange={() =>
                    handleChange(summary.foods, !checked || indeterminate)
                  }
                />
              }
              title={title}
              label={summary.name}
              slotProps={{
                typography: {
                  sx: { fontWeight: "medium" },
                },
              }}
            />
          </div>
        </TableCell>
        <TableCell></TableCell>
        <TableCell className="text-end">
          {showCopyIndividual ? (
            <FlatChip
              size="small"
              icon={<ContentCopyIcon />}
              onClick={copyTextToClipboard}
              label={NUTRIENT_FORMAT.format(summary.calories)}
            />
          ) : (
            NUTRIENT_FORMAT.format(summary.calories)
          )}
        </TableCell>
        {NUTRIENT_PROPS.map((prop) => (
          <TableCell key={prop} className="text-end">
            {showCopyIndividual ? (
              <FlatChip
                size="small"
                icon={<ContentCopyIcon />}
                onClick={copyTextToClipboard}
                label={formatNutrientPropValue(summary, prop)}
              />
            ) : (
              formatNutrientPropValue(summary, prop)
            )}
          </TableCell>
        ))}
      </TableRow>
      {displayedFoods.map((foodLog) => (
        <FoodLogRow key={foodLog.name} foodLog={foodLog} />
      ))}
    </>
  );
}

export function TotalsRow({
  foodLogsResponse,
}: {
  foodLogsResponse: NutritionLogsResult;
}) {
  const summary: MealTypeSummary = {
    id: "total",
    name: "Total",
    foods: foodLogsResponse.dataPoints,
    ...foodLogsResponse.summary,
  };

  return <MealTypeRows summary={summary} />;
}

export function RemainingMacrosRows({
  values,
  label,
}: {
  values: NutritionMacroGoals;
  label: string;
}) {
  return (
    <>
      <TableRow
        sx={{
          bgcolor: (theme) =>
            theme.palette.mode === "dark"
              ? "rgba(255, 255, 255, 0.05)"
              : "#f8fafc",
        }}
      >
        <TableCell
          colSpan={2}
          className="font-medium"
          sx={{ paddingLeft: "43px" }}
        >
          <div className="flex flex-row items-center">
            <Typography>{label}</Typography>
          </div>
        </TableCell>
        <TableCell className="text-end">
          <FlatChip
            size="small"
            icon={<ContentCopyIcon />}
            onClick={copyTextToClipboard}
            label={NUTRIENT_FORMAT.format(values.calories)}
          />
        </TableCell>
        {NUTRIENT_PROPS.map((prop) => (
          <TableCell key={prop} className="text-end">
            <FlatChip
              size="small"
              icon={<ContentCopyIcon />}
              onClick={copyTextToClipboard}
              label={formatNutrientPropValue(values, prop)}
            />
          </TableCell>
        ))}
      </TableRow>
    </>
  );
}

export function NutritionGoalsRow({
  values,
  label,
  unit,
}: {
  values: NutritionMacroGoals;
  label: string;
  unit?: string;
}) {
  return (
    <TableRow>
      <TableCell colSpan={2} sx={{ paddingLeft: "43px" }}>
        <div className="flex flex-row items-center">
          <Typography>{label}</Typography>
        </div>
      </TableCell>
      <TableCell className="text-end">
        {NUTRIENT_FORMAT.format(values.calories)} {unit || ""}
      </TableCell>
      {NUTRIENT_PROPS.map((prop) => (
        <TableCell key={prop} className="text-end">
          {formatNutrientPropValue(values, prop)} {unit || ""}
        </TableCell>
      ))}
    </TableRow>
  );
}

export function NutritionGoalsSummary({ totals }: { totals: FoodLogSummary }) {
  const foodLogGoalsPosition = useAtomValue(foodLogGoalsPositionAtom);
  const foodLogTotalsPosition = useAtomValue(foodLogTotalsPositionAtom);
  const macroGoals = useAtomValue(macroGoalsAtom);

  const remainingMacros = {
    calories: macroGoals.calories - totals.calories,
    carbs: macroGoals.carbs - totals.carbs,
    fat: macroGoals.fat - totals.fat,
    fiber: macroGoals.fiber - totals.fiber,
    protein: macroGoals.protein - totals.protein,
    sodium: macroGoals.sodium - totals.sodium,
  };
  const macrosPercentages = {
    calories: (totals.calories * 100) / macroGoals.calories,
    carbs: (totals.carbs * 100) / macroGoals.carbs,
    fat: (totals.fat * 100) / macroGoals.fat,
    fiber: (totals.fiber * 100) / macroGoals.fiber,
    protein: (totals.protein * 100) / macroGoals.protein,
    sodium: (totals.sodium * 100) / macroGoals.sodium,
  };

  return (
    <>
      <RemainingMacrosRows values={remainingMacros} label="Remaining" />
      <NutritionGoalsRow
        values={macrosPercentages}
        label="Nutrition goals (%)"
        unit="%"
      />
      <NutritionGoalsRow values={macroGoals} label="Nutrition goals" />
      {
        // don't repeat the total line if the settings are set to display it in the same position
        foodLogGoalsPosition != foodLogTotalsPosition &&
          foodLogTotalsPosition != "both" &&
          foodLogGoalsPosition != "both" && (
            <NutritionGoalsRow values={totals} label="Total" />
          )
      }
    </>
  );
}
