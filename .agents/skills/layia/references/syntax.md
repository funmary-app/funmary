# Layia syntax

- [File](#file)
- [Rooms and shapes](#rooms-and-shapes)
- [Rows, columns, and rings](#rows-columns-and-rings)
- [Floors](#floors)
- [Doors and windows](#doors-and-windows)
- [Stairs, routes, and links](#stairs-routes-and-links)
- [Names](#names)
- [Styles](#styles)
- [Properties](#properties)
- [Warnings](#warnings)

## File

Properties of the building first, then `style`, `floor`, and `route` in any order. A statement ends at the end of the line or at `;`. The `{` of a block is on the line of its statement.

| Part                 | Form                                                                 |
| -------------------- | -------------------------------------------------------------------- |
| Name                 | `[Reading room]`; `[]` is a room without a name                      |
| String               | `"text"` or `'text'`, on one line                                    |
| Word (ID, kind, key) | Lowercase ASCII letter, then lowercase letters, digits, and `-`      |
| Number               | `3`, `-1.5`; up to 6 decimals, no `+` and no exponent                |
| Escapes              | `\` before ASCII punctuation, such as `\]`, `\{`, and `\\` in a name |

## Rooms and shapes

`[NAME] #ID at X,Y turn ANGLE SHAPE .KIND { ... }`. Only the name and `at` are required. A room can have several kinds.

```layia
floor 1 {
  [Rectangle] at 0,0 4x3
  [Circle] at 5,0 3x3 round  // at is the corner of the box around it
  [Turned] at 12,0 turn 30deg 4x2  // clockwise around 12,0
  [Triangle] at 0,5 shape 0,0 4,0 0,3
  [Bay] at 6,5 shape 0,0 4,0 ~6,2 4,4 0,4  // an arc through 6,2
  [Pond] at 14,5 shape ~0,2 ~4,0 ~9,3 ~5,5 ~3,7  // one smooth curve
  [L-shaped] at 0,10 6x2 { add at 0,2 2x3 }
  [Ring] at 8,10 5x5 round { cut at 1,1 3x3 round }
  [Help point] at 15,14 .help  // no shape: a point
}
```

- The points of a `shape` count from the position of the room. The last point is joined to the first, which is not repeated.
- One `~` point between two corners makes an arc, several in a row make a curve. If the shape has a corner, start with it.
- `add` and `cut` count from the position of the room, and take `turn` but no name.
- Rooms can contain rooms. The block of a point can only contain properties and `style`.
- `elevation 0.6` raises the floor of a room, and `elevation 0 at 1,0 to 0.5 at 1,10` makes a ramp.

## Rows, columns, and rings

```layia
floor 1 {
  row at 0,0 each 3x5 .guest-room {
    [101..104] { door at 1,5 }
    skip to 15  // leaves 12 to 15 empty
    [105] 4x5 .suite { door at 1,5 }  // its own size and kind
  }
  column at 0,8 each 6x3 { [A] [B] [C] .office }
  ring at 10,8 20x20 inner 10x10 each 60deg .shop {
    [Books]  // starts at the top, clockwise
    skip to 120deg
    [Toys] 90deg
  }
}
```

- `skip to` takes an X in a `row`, a Y in a `column`, and an angle in a `ring`. X and Y count like the position of the run, not from its start.
- A room that has a kind of its own does not get the kinds of the run.
- Several names before the other parts share them. An ID can only follow a single name.
- In a range, both ends have the same text before the number: `[Room A-1..Room A-12]`.
- Positions in the block of a room in a ring count from the position of the ring.

## Floors

```layia
floor B1 [Basement] { [Archive] at 0,0 16x8 }
floor G [Ground floor] {
  level: 0
  outline at 0,0 40x24 { cut at 16,8 8x8 round }
}
floor 2,4..6 [{floor}F] {
  row at 0,0 each 3x5 { [{floor}01..{floor}08] }
}
```

- Numbers, `B1`, and `-1` need no `level`. Any other label does, such as `G` or `M2`.
- An `outline` is the shape of the floor. Its block can contain `add`, `cut`, and `allow`. Only a floor with an outline has an outside.
- `{floor}` is the label of the floor, in names and strings inside a floor.
- `floor 1 [Entrance] from "1.layia"` puts the contents of the block into a file of their own, relative to this file. That file has no `building`, `floor`, `route`, or `style`. `floor 1..5 from "{floor}.layia"` works too.

## Doors and windows

```layia
floor 1 {
  outline at 0,0 12x8
  [Hall] at 0,0 8x8 {
    door at 0,3 to 0,5 .entrance { alt: "Opens by itself" }
    door at 8,2
    window at 2,0 to 6,0
  }
  [Exit only] at 8,4 4x4 {
    door at 0,2
    door at 4,2 { pass: "out" }
  }
}
```

- Written in the block of a room or a floor, with positions that count from there. `to` gives the other end.
- `pass` of a door is `"none"`, `"in"`, or `"out"`, seen from the room whose block it is in.
- On a round or slanted wall, a rounded position is close enough.

## Stairs, routes, and links

```layia
floor 1 {
  [Lobby] #lobby at 0,0 8x6 { door at 8,3 }
  [Escalator] #escalator at 8,0 2x6 { pass: "up" }
  [Bridge] #bridge at 0,6 8x2 { link: "annex.layia" 2#bridge }
}
floor 2 {
  [Escalator] #escalator at 8,0 2x6 {
    pass: "up"
    door at 0,3
  }
  [Gallery] #gallery at 0,0 8x6
}

route [Highlights] 1#lobby #escalator 2#gallery .tour { alt: "Takes about 40 minutes" }
```

- `pass` of a room is `"up"`, `"down"`, both, or `"none"` for a room that people cannot walk through. Both floors need the direction.
- A `route` is outside of the floors and has a name and at least two stops, `FLOOR#ID`. Without the label, a stop is on the floor of the stop before it. The doors and stairs between the stops are not listed.
- `link` names the file of another building, and optionally a room in it.

## Names

```layia
language: "ja"

floor 1 [1階] {
  name-en: "First floor"
  [心理学{wrap}実験室] at 0,0 3x5 {
    name-en: "Psychology {wrap}laboratory"
    alias: "B101", "実験室"
  }
  [Delta vista] at 10,0 shape 0,0 2,0 4,11 0,11 { name at 0.5,6 2.5x4 }
}
```

- `{wrap}` marks where a line of the name can end. It helps with long names in languages without spaces.
- `name at X,Y WxH` is a rectangle for the name, if the middle of the room is a bad place. A room has at most one.
- `name-en`, `alt-en`, and `building-en` are translations. They need the text that they translate, and `language` says which language that is in.

## Styles

```layia
floor 1 { [Lobby] #lobby at 0,0 8x6 .shop }

style {
  .layia { --layia-room: white }
  .shop { fill: #fbe6cd }
  #lobby { stroke: crimson }
}
```

- The text between the braces is CSS for the SVG, so it uses `fill` and `stroke`, not `background` and `border`. Comments in it are `/* */`.
- Classes that always exist: `.layia` (the drawing), `.layia-outline`, `.layia-room`, `.layia-point`, `.layia-door`, `.layia-window`, `.layia-name`.
- Variables on `.layia`: `--layia-background`, `--layia-floor`, `--layia-room`, `--layia-wall`, `--layia-door`, `--layia-window`, `--layia-point`, `--layia-text`.
- `style from "map.css"` uses a file.
- There can be several `style` statements. Put one for the whole map at the end of the file.
- In the block of a floor, a `style` only applies to that floor. In the block of a room, it only applies to that room, its doors and windows, and the rooms inside: `[Garden] at 12,4 8x8 { style { .layia-room { fill: #dfeed8 } } }`. It wins over the styles around it.
- Rows, routes, outlines, and doors cannot contain `style`, and a floor file cannot contain `style from`.

## Properties

| Key                    | Where                                  | Value                                                 |
| ---------------------- | -------------------------------------- | ----------------------------------------------------- |
| `building`, `language` | File                                   | String                                                |
| `unit`                 | File                                   | The length of 1, such as `"1m"`, `"50cm"`, or `"1ft"` |
| `level`                | Floor                                  | Number                                                |
| `alt`                  | Room, door, window, route              | A description for people who cannot see the map       |
| `alias`                | Room                                   | Strings, separated by `,`                             |
| `allow`                | Room, outline, door, window, route     | Codes of warnings, separated by `,`                   |
| `pass`                 | Room, door                             | See above                                             |
| `link`                 | Room                                   | See above                                             |
| `x-...`                | File, floor, room, door, window, route | Your own data: a string or a number                   |

Any other key is an error. The same key cannot be used twice in a block.

## Warnings

| Code                         | Usual cause                                                                       |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `rooms-overlap`              | A wrong size or position. A room inside another one belongs in its block          |
| `room-outside`               | A position in a block that counts from the building instead of the room           |
| `cut-misses`, `add-apart`    | The same, for `cut` and `add`                                                     |
| `sides-cross`, `shape-empty` | The points of a `shape` are in the wrong order                                    |
| `wall-missing`               | The door is not on a wall, often because its position counts from the wrong place |
| `door-unclear`               | A door where more than two places meet. Move it away from the corner              |
| `route-broken`               | A missing door, or stairs without `pass` on one of the floors                     |
