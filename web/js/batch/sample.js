// The example file offered for download and the instruction that is copied for a chat model.
export const EXAMPLE = `# One image for each block. Blocks are separated by an empty line.
# "Negative:" is optional; without it the negative prompt of the page is used.
# Lines that start with # are ignored.

a red fox in a snowy forest, golden hour, detailed fur, sharp focus
Negative: blurry, low quality, text

a castle on a cliff above the sea, dramatic clouds, cinematic light

portrait of an old sailor, oil painting, warm colours
Negative: cartoon, watermark
`;

export const INSTRUCTION = `Write a text file with {count} prompts for an image generator, one image per prompt.
Format: every prompt is its own block, blocks are separated by an empty line.
The first line of a block is the prompt. A second line "Negative: ..." with the negative prompt is optional.
No numbering, no quotes, no comments, no explanations: only the blocks.
Example:

a red fox in a snowy forest, golden hour, detailed fur
Negative: blurry, low quality

a castle on a cliff above the sea, dramatic clouds

Theme: {theme}
`;
