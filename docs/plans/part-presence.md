# Asking whether a part draws, without building it

A design, built. It replaces the resolve-to-test approach behind
`children().isEmpty()` and arc's `Given`, which was safe only for overlay
content the server never renders.

## The problem

The compiler hands a component every prop value that builds DOM as one
Block, a conditional included: `header={x ? <b /> : undefined}` crosses
as `_$block(() => x ? … : undefined)` whichever way `x` goes. Inside the
component `props.header !== undefined` is therefore always true, and a
wrapper drawn around the part (a header strip, a footer bar, an actions
row) is drawn empty.

`children(() => props.header).isEmpty()` fixed the answer by building the
part and looking at what came out. In a client render that is only
wasteful. While hydrating it is wrong: the part's template claims the next
server node at the cursor, which is the wrapper the part lives in, so the
claim walk goes out of order, reports a structure mismatch and rebuilds the
region. Every server-rendered component converted that way failed its
hydration test.

## Options considered

Deferring the wrapper decision at run time means building the wrapper
first and the part inside it, then removing the wrapper if the part turned
out empty. The server never wrote that wrapper for an empty part, so the
client would need a second path that peeks at the server's range while
hydrating and the ordinary one otherwise. Two implementations that must
agree, and H2 says the client's condition, not the wire, decides an arm.

Reading the answer off the source is possible because the shape of the
choice is visible to the compiler. A part written as `c ? <A /> : <B />`,
`c && <A />`, `a ?? <B />`, a list of such holes, or a fragment of them
draws nothing exactly when the choice lands on a value that draws nothing.
Evaluating the choice with each construction replaced by a value that
draws answers the question and builds nothing.

## The design

The shape pass gives a Block whose body chooses a second argument, its
presence probe: the same expression with every construction (intrinsic
JSX, a compiled unit, a flow region, a component call) replaced by `1`.
`_$block(() => x() ? <b /> : undefined, () => x() ? 1 : undefined)`.
Both backends run the same pass, so the server and the client ask the
same question of the same data. `block()` in core stores the probe on the
Block under a symbol.

`children().isEmpty()` stops resolving. It reads the raw value the
accessor was given and walks it: a Block answers from its probe, a Cell is
read, an array draws when any entry does, and `null`, `undefined`,
booleans and `""` draw nothing. Nothing is built, so the wrapper chosen
from the answer is built first and the part inside it second, which is
the order the server wrote and the claim walk expects. The probe reads
the same signals the choice does, so the answer stays live.

This is one implementation for both paths. A client render and a hydrating
render ask the same function, and `Given` in arc keeps its shape and loses
its restriction to overlay content.

## What the probe cannot see

A leaf the probe keeps must only read: a literal, a name, a member, a prop
read, a signal accessor's call. A leaf that calls anything else might
build, so such a Block gets no probe and counts as drawing, which is what
`!== undefined` always said. A component written directly
(`footer={<Actions />}`) also counts as drawing even if it renders
nothing, because knowing would mean running it. A caller who wants the
footer gone passes `undefined` rather than a component that renders
nothing.

## Converting components

A presence check on a part typed `Child` uses `Given` where the part is
drawn, or `children(() => props.x)` when the answer is also needed for a
class, a data attribute or a combined condition, rendering the resolved
accessor rather than the raw prop so the part is built once. Checks that
mean something other than presence, such as `icon !== null` to turn a
default icon off, stay as they are. Each converted component class gets a
hydration test that renders it on the server with its parts present and
hydrates it with no mismatch and every node kept.
