/** Short, common, unambiguous words for passphrases. */
export const WORDLIST: readonly string[] = `
acorn actor adapt alarm album alley amber anchor angle apple apron arch arrow aspen atlas attic
autumn bacon badge baker bamboo banjo barn basil beach beacon beaver berry bison blanket blossom
boat bonus book boost bottle branch bread breeze brick bridge bronze brook bubble bucket cabin
cactus camel candle canoe canyon carbon carpet castle cedar cellar chalk cherry chess chimney
cider cinder circle citrus clay cliff clock cloud clover cobalt coffee comet copper coral cotton
cradle crane crater creek crown crystal curtain daisy dancer delta desert diamond dinner dolphin
dragon drift drum eagle earth ember engine fabric falcon farm feather fern ferry fiddle field
finch fjord flame flint flower forest fossil fountain fox frost galaxy garden garlic gazelle
ginger glacier globe goose granite grape gravel harbor harvest hazel heron hill honey horizon
island ivory jacket jaguar jasmine jungle kettle kitten ladder lagoon lantern lava lemon lily
lizard lotus lumber magnet maple marble meadow melody mint mirror monsoon moss mountain mulberry
nectar needle nickel noodle oasis ocean olive onion orange orchid otter oyster paddle palace
panda paper parrot peach pebble pepper piano pillow pine planet plum pocket pond poppy prairie
pumpkin puzzle quartz quill rabbit radish rainbow raven reef ribbon river rocket saddle saffron
sage sailor salmon sand satin scarlet shadow silver sketch slate snow spark spice spider spring
squirrel stone storm sugar summer sunset swan tablet teapot thistle thunder tiger timber tomato
tulip tunnel turtle umbrella valley velvet violet walnut wheat willow window winter wolf yarrow
zebra zephyr anvil basket candy dune eel flute gadget hammer igloo jelly kayak llama mango nutmeg
opal pearl robin sparrow thimble vase wagon yogurt
`
  .split(/\s+/)
  .filter(Boolean);
