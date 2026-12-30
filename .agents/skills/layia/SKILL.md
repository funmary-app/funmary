---

name: layia
description: Write, edit, review, and fix maps of buildings in the Layia format (`.layia` files). Use it whenever a task touches a `.layia` file or a `layia` code block, and also when someone wants a floor plan, guide map, evacuation map, seating plan, or room layout as text that can be kept in Git, even if they do not mention Layia. Covers rooms, shapes, rows of rooms, doors, stairs, routes, several floors, translations, and the colors of the drawing.
---

# Writing Layia maps

Layia describes a building as text: floors, rooms with positions and sizes, doors, and routes. It is a young format, so do not guess syntax from JSON, Mermaid, SVG, or CSS. Everything that the specification does not define is an error.

```layia
building: "Town Library"
unit: "1m"

floor 1 [Ground floor] {
  outline at 0,0 20x12
  [Lobby] #lobby at 0,0 8x12 .hall {
    alt: "Lobby with a help desk on the left"
    [Help desk] at 1,4 2x3 .desk
    door at 0,9 to 0,11 .entrance
    door at 8,8
  }
  row at 8,0 each 4x5 .office {
    [101..102] { door at 2,5 }
    [Stairs] #stairs .stairs {
      pass: "up", "down"
      door at 2,5
    }
  }
}

floor 2 {
  outline at 0,0 20x12
  [Reading room] #reading at 0,0 16x12 .hall { door at 16,6 }
  [Stairs] #stairs at 16,0 4x5 .stairs {
    pass: "up", "down"
    door at 2,5
  }
}

route [Way to the books] 1#lobby #stairs 2#reading

style {
  .hall { fill: #cfe3f5 }
}
```

## Workflow

1. **Collect the facts.** Settle the unit, the size of the building, and what is known about each room. From a picture or a description, positions are estimates: pick a grid (1 unit = 1 m works well), and tell the user which parts are guessed. Do not invent rooms, names, or doors to fill gaps.
2. **Set one origin for all floors.** The top left corner of the building is easiest. X grows to the right and Y grows **down**. Stairs and elevators have the same X and Y on every floor.
3. **Write the large parts first**: `outline`, then the big rooms, then rows of similar rooms, then doors. Read [references/syntax.md](references/syntax.md) for any statement that is not in the example above, before you write it.
4. **Check, format, and draw** after each step that matters, not only at the end:

   ```sh
   npx layia check map.layia
   npx layia format map.layia
   npx layia draw --output drawings map.layia
   ```

   If `layia` is not in the project, `npx` downloads it. In a pnpm workspace, `pnpm exec layia` is more reliable than `npx`.
5. **Look at the drawing.** `check` cannot know that a room is on the wrong side. Open the SVG in a browser, or convert it to PNG if you can only view that, and compare it with the source. If you cannot view it, say so instead of claiming that the map looks right.

A map is done when `check` prints nothing. An error has to be fixed. A warning is usually a mistake too: fix its cause, and write `allow: "rooms-overlap"` (or another code) in the block only if the author really means it.

## What goes wrong most often

- **Spaces inside values.** It is `at 0,0 4x3`, never `at 0, 0` or `4 x 3`.
- **The order of the parts is fixed**: `[Name] #id at X,Y turn 30deg 4x3 .kind { ... }`.
- **Properties come first in a block**, before rooms, doors, and other statements. Text is in quotation marks: `alt: "Staff only"`.
- **Positions in a block count from the room**, not from the building. A door in the right wall of an 8x6 room at 20,10 is `door at 8,3`.
- **Rooms in a `row`, `column`, or `ring` have no `at`.** They follow one another, and `skip to` leaves a space.
- **IDs and kinds are lowercase words**: `#room-a`, `.meeting-room`. Names can be anything: `[Room A]`.
- **Doors go where two places meet.** Write each door once, in the block of one of its rooms. The parser finds out what it connects, and `wall-missing` means that the position is not on a wall.
- **A room without any door is open to the place around it.** As soon as it has one door, people can only pass there.
- **Stairs need three things on each floor**: the same ID, `pass: "up", "down"`, and a way to reach them. The same ID alone does not connect floors.
- **`//` is the only comment**, and it also hides a `}` after it on the same line. Statements on one line are separated by `;`.
- **`{`, `]`, and `\` in a name need a `\`**, and `{name}`-style placeholders do not exist. Only `{floor}` and `{wrap}` have a meaning.

## Choosing good statements

- Use `row`, `column`, and ranges such as `[101..112]` instead of many positions. Moving one number then moves all of them.
- Use one `floor 3..10` for floors that share a plan, with `[{floor}01..{floor}08]` for the room numbers.
- Give an ID only to rooms that a route, a link, a style, or another floor refers to.
- Reuse a few kinds (`.office`, `.stairs`, `.toilet`) and color them in one `style` at the end of the file. For something that exists only once, a `style` in the block of the room is enough. Kinds are free words, so look for existing ones in the project first.
- Write `alt` for things that the name does not say. `alias` is for other names that people search for.
- Draw corridors by leaving them out: with an `outline`, everything that is in no room is the floor itself.
- When you edit a file, keep its comments, IDs, and kinds. Other files and programs can refer to them.

## Fixing messages

Errors and warnings name the line and mostly say what to write. If the cause is unclear, reduce the file to that line and its blocks. If a tool rejects `{wrap}` or `name at`, it is older than 1.0.0. The complete rules are in the [specification](https://github.com/funmary-app/layia/blob/main/docs/spec/en/layia.md).

To use a map in a program, a website, or CI, see the `layia-tools` skill from the same repository, if it is installed.
