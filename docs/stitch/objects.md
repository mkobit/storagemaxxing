# Object guide

Read this guide before you make or change a design.
It defines the objects of the drawer planner. The picture is in `object-map.html`.
Design the objects first, then the screens that contain them.

## The product

A person measures a drawer and asks: which storage system fits best here, and what do I buy or print?
The person can also try a pack from a store, or containers that they have, before they buy anything.
The app shows a layout, what fits, what is left over, and makes a list of parts.
The drawing is the main tool. The app is one workspace, not a sequence of steps.

## The objects

| Object         | What it is                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------ |
| Project        | Everything that the user plans together                                                          |
| Group          | A chest or a room. A drawer can be in no group                                                   |
| Space          | A place to fill: a drawer, a shelf, or a counter. It can have any shape. The example is a drawer |
| Zone           | A region of a space with its own rules. A zone can be inside another zone                        |
| Base           | A part that other parts sit on, for example a baseplate or a board. It is optional               |
| Bin            | One instance of a part, at one position                                                          |
| Rule           | A limit, a choice, or a quantity for a project, a group, a drawer, or a zone                     |
| System         | A family of parts, for example Gridfinity, Schaller, Akro-Mils, or openGrid                      |
| Part           | The type of a bin or a base: a product to buy, print, or cut                                     |
| Inventory item | A pack or a part that the project can use, with its count. All drawers share the inventory       |
| BOM item       | One thing to buy, print, or cut, with its count                                                  |
| Change         | One entry in the history                                                                         |

The core is space, zone, rule, and part.
A part is a type, and a bin or a base is an instance of it. All instances of one type have the same size and system. Each bin has its own position and pin.
A bin sits on a base or directly on the space. A zone is not physical, so nothing sits on a zone.
Unused area is not an object. It is what is left in a zone after the bins are placed.

## How each design uses the objects

- An object looks the same and has the same actions in each place where it appears: in the drawing, in a list, and in the details.
- Show the most important item of an object first. The object map has the order.
- Put the actions of an object on the object, and show them when the user selects it. Do not show all buttons at the same time.
- In the details, hide each line that has no value or that says "no".
- A nested object is a link: from a drawer the user can go to its zones, and from a rule to the bins that meet it.
- Use only the objects, the actions, and the states in this guide and in the object map. If a screen needs a new one, ask.

## Zones, bases, and rules

- A blocked zone is a zone with the rule "nothing goes here". Show it as "Blocked". A low zone shows its height limit.
- When a zone uses Gridfinity, the app adds a baseplate. Show the zone and its base together, without a panel for layers. The user can change the type of baseplate, set the largest tile, or select "align only".
- A rule is "must" or "prefer", and it is "met" or "not met". A height limit and "leave open" have no "must" or "prefer".
- "Keep at least" counts in total or in each drawer. When the user selects the rule, show the split, for example 2 + 2 + 2, and mark those bins in each drawer.
- These are settings of a bin and not rules: pinned, keep size, keep in this drawer, and keep together. Do not show one lock.
- A bin on a base belongs to the base. When the user slides the base, its bins move with it and stay in their cells. A pinned bin moves too, because it is pinned to the base.

## Inventory

- A pack has a fixed number of bins in one or more sizes. The user can have several packs, and also single containers.
- The count is a hard limit. The user cannot place bin 26 from a pack of 25.
- For each size, show how many are placed and how many are left over. The user can drag a left-over bin into a drawer.
- Say "have" or "may buy". A size from a store listing says "listed size", and the user can correct it.
- A system without an inventory item has no limit, for example bins to print.
- There is no buffer setting. The user corrects the size of a bin, or blocks a strip at the edge of the drawer.

## A bin on the drawing

- Draw each bin to scale. A bin of 3 × 3 cells is larger than a bin of 2 × 3 cells.
- Show its size in cells first, for example 3 × 3. Show its real size separately, for example 125.5 × 125.5 mm. A bin without a grid has only its real size.
- Show less on a small bin. The section [Text on a bin](#text-on-a-bin) says what each size shows.
- In the details of a bin, use two groups. The first has the name of the part, and shows what is the same for all bins of this type. The second is "This bin", and shows what belongs only to this bin.
- The system icon shows which system the bin comes from. One zone can mix systems. Show the icon on the bins only if the drawer has more than one system. Use a simple shape for each system, and not the logo of a maker.
- A drag moves the bin and does not pin it. A separate action pins it, and then it shows a pin.
- On the bin: move, rotate, swap, and remove. All other actions are in the details.

## Text on a bin

A drawer can have 50 bins, so each word on a bin repeats many times. This order is **provisional**.

| Bin                | Shows                                                       |
| ------------------ | ----------------------------------------------------------- |
| Small, 1 cell wide | Size, and a dot in its real color                           |
| Medium             | Label if it has one, size, and the color dot                |
| Large, or selected | Label if it has one, size, and the color chip with its name |

- If a bin has a label, the label is first and the size is below it. The label is the word of the user.
- Show no more than one label, one size, and one color. Use icons without text for the pin and the system.
- Do not write what is the same for most bins, for example "bin", "loose", "no grid", "listed size", or the name of the system. This text is in the details.
- A bin without a grid shows its size with the unit, for example 9 × 6 in. A bin on a grid shows its size in cells, for example 3 × 3. Its real size is in the details.
- Do not make text smaller to make it fit. Remove the least important item: first the color name, then the label.

In the details, use short words that say how many bins change:

| Say                                     | Do not say                     |
| --------------------------------------- | ------------------------------ |
| All 4 bins of this type                 | Same for all 4 in this project |
| Only this bin                           | This bin                       |
| Color                                   | Real color, part color         |
| 2 of 3 used, 1 left                     | Inventory item: 2 of 3 placed  |
| All 25 are used. Add a pack to use more | Inventory limit exceeded       |

## Color and unused area

- The drawing color shows the type. A bin has a light tint and a thick border in this color. Bins of the same size have the same drawing color.
- The real color is the color of the object. Show it only as a dot or a chip, for example "Black", "Clear", or a color that the user named, such as "Shop red".
- The user sets the label and the real color on the type or on one bin. A bin uses the look of its type until the user changes it on that bin.
- A bin without a real color has no dot and no chip.
- A zone and a drawer show their use, for example 80% bins, 15% free, and 5% off grid. A click on a free place selects the zone and lets the user add a bin there.
- The reasons for unused area are: free, clearance, off grid, too small, and blocked. Free, blocked, and wasted space must look different. Off grid and too small are wasted space.
- A bin on a grid uses full cells. If its body is smaller, the rest of its cells is off grid.
- Clearance is the small space around each bin. It is not a strip at the edge of the drawer.
- Bins and unused area together are 100% of the drawer. A base is not counted.

## Words

- Use sentence case.
- Say zone, not area, reserved region, or dead zone. Say bin, not box. Say BOM, not parts list.
- Say blocked, not reserved. Name the setting, and do not say locked.
- Do not show the words surface, constraint, hard, or soft.

## Example data

Use this drawer, so that the numbers agree. Do not calculate new totals.

- Project "Home", group "STORKLINTA chest", and three drawers of 24 × 15 3/4 × 6 in that share their size.
- "Drawer 1" has these zones:
  - "Small parts", at the left: use Gridfinity. Its base is 9 × 9 cells, in four tiles of 6 × 6 cells or smaller.
  - "Front row", inside "Small parts": keep at least 3 bins of 3 × 3 cells. This rule is met.
  - "Loose tools", at the right: leave open.
  - "Slide", a strip of 15 mm at the right edge: blocked.
- It has six bins of 3 × 3 cells and three bins of 2 × 3 cells. A region of 3 × 3 cells is free.
- Totals: 51.7% bins, 0.4% clearance, 42.0% free, 3.4% off grid, and 2.5% blocked.

## Do not show

- Groups of bins by their contents, for example fasteners.
- Steps that the user must complete in sequence.
- The grid or the system as a part of the project dimensions.
- "Generate BOM" as a main action, or a permanent BOM panel.
- Stacked bins, 3D views, cable channels, dividers, alignment lines, a real color preview, or an optimize action. These come later or are out of scope.
