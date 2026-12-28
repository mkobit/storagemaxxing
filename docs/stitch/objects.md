# Object guide

Read this guide before you make or change a design.
It defines the objects of the drawer planner. The picture is in `object-map.html`.
Design the objects first, then the screens that contain them.

## The product

A person measures a drawer and asks: which storage system fits best here, and what do I buy or print?
The app shows a layout, compares systems, and makes a list of parts.
The drawing is the main tool. The app is one workspace, not a sequence of steps.

## The objects

| Object       | What it is                                                                   |
| ------------ | ---------------------------------------------------------------------------- |
| Project      | Everything that the user plans together                                      |
| Group        | A chest or a room. A drawer can be in no group                               |
| Drawer       | One flat face with a height. It can also be a counter or a desk              |
| Zone         | A region of a drawer with its own rules. A zone can be inside another zone   |
| Base         | A baseplate or a board below the bins. It is optional                        |
| Bin          | One part at one position in the drawer                                       |
| Empty space  | A region without a bin. The app calculates it and gives one reason           |
| Rule         | A limit, a choice, or a quantity for a project, a group, a drawer, or a zone |
| System       | A family of parts, for example Gridfinity, Schaller, Akro-Mils, or openGrid  |
| Catalog part | A product that the user can add                                              |
| BOM item     | One thing to buy, print, or cut, with its count                              |
| Change       | One entry in the history                                                     |

## How each design uses the objects

- An object looks the same and has the same actions in each place where it appears: in the drawing, in a list, and in the details.
- Show the most important item of an object first. The object map has the order.
- Put the actions of an object on the object, and show them when the user selects it. Do not show all buttons at the same time.
- A nested object is a link: from a drawer the user can go to its zones, and from a rule to the bins that meet it.
- Use only the objects, the actions, and the states in this guide and in the object map. If a screen needs a new one, ask.

## Zones, bases, and rules

- A blocked zone is a zone with the rule "nothing goes here". Show it as "Blocked". A low zone shows its height limit.
- When a zone uses Gridfinity, the app adds a baseplate. Show the zone and its base together, without a panel for layers. The user can change the type of baseplate, set the largest tile, or select "align only".
- A rule is "must" or "prefer", and it is "met" or "not met". A height limit and "leave open" have no "must" or "prefer".
- "Keep at least" counts in total or in each drawer. When the user selects the rule, show the split, for example 2 + 2 + 2, and mark those bins in each drawer.
- These are settings of a bin and not rules: its position (free, prefer, or must), fixed size, fixed drawer, and keep together. Do not show one lock.

## Color and empty space

- The fill color of a bin shows its size. Bins of the same size have the same color.
- The part color is the real color of the object. Show it as a small swatch.
- The reasons for empty space are: free, clearance, off grid, too small, and blocked. Free, blocked, and wasted space must look different. Off grid and too small are wasted space.
- Clearance is the small space around each bin. It is not a strip at the edge of the drawer.
- Bins and empty space together are 100% of the drawer. A base is not counted.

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
- Stacked bins, 3D views, cable channels, dividers, or an optimize action. These come later or are out of scope.
