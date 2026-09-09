import { Config } from '@remotion/cli/config';

import { webpackOverride } from './webpack-override.mjs';

/**
 * The studio and the CLI read this; `scripts/*.mjs` pass the same override
 * explicitly, so both paths bundle identically. The override itself carries the
 * argument for what is in it.
 */
Config.overrideWebpackConfig(webpackOverride);

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
