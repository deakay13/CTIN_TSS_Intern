"use strict";

const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");
const build = require("@microsoft/sp-build-web");
const webpack = require('webpack');

// Parse --env command line argument to set NODE_ENV
const envArgIndex = process.argv.indexOf('--env');
if (envArgIndex > -1 && process.argv.length > envArgIndex + 1) {
  const envValue = process.argv[envArgIndex + 1];
  process.env.NODE_ENV = envValue;
  console.log(`[Gulp] Configuration: NODE_ENV set to '${envValue}' via CLI argument.`);
}

const copyDirectoryRecursive = (sourceDir, targetDir) => {
  if (!fs.existsSync(sourceDir)) {
    return;
  }
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  const entries = fs.readdirSync(sourceDir, { withFileTypes: true });
  for (const entry of entries) {
    const sourcePath = path.join(sourceDir, entry.name);
    const targetPath = path.join(targetDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryRecursive(sourcePath, targetPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(sourcePath, targetPath);
    }
  }
};

build.addSuppression(
  `Warning - [sass] The local CSS class 'ms-Grid' is not camelCase and will not be type-safe.`
);

// Suppress warnings about gulp-sass and gulp-clean that are actually info messages or occur during webpack configuration
build.addSuppression(/to resolve project "gulp-sass"/);
build.addSuppression(/to resolve project "gulp-clean"/);
build.addSuppression(/Ensure it has been linked/);
build.addSuppression(/Failed to resolve project/i);
build.addSuppression(
  `Warning - [configure-webpack] Unable to resolve project "gulp-clean". Ensure it has been linked.`
);
build.addSuppression(
  `Warning - [configure-webpack] Unable to resolve project "gulp-sass". Ensure it has been linked.`
);

const generateEnvConfigTask = build.subTask(
  "generate-env-config",
  (_, __, done) => {
    const nodeEnv = process.env.NODE_ENV || '';
    const envFileName = nodeEnv === 'staging' ? '.env.staging' : '.env';
    console.log(`[EnvConfig] Loading configuration from ${envFileName}...`);
    const envPath = path.join(__dirname, envFileName);
    if (!fs.existsSync(envPath)) {
      console.warn(
        "⚠️  .env file not found — skipping EnvConfig.ts generation"
      );
      done();
      return;
    }
    const envVars = dotenv.parse(fs.readFileSync(envPath, "utf-8"));
    const lines = ["// Auto-generated from .env"];

    for (const [key, value] of Object.entries(envVars)) {
      let parsedValue = value.trim();
      const lower = parsedValue.toLowerCase();
      if (lower === "true" || lower === "false") {
        parsedValue = lower;
      } else {
        parsedValue = JSON.stringify(parsedValue);
      }
      const exportKey = key.startsWith("ENV_") ? key : `ENV_${key}`;
      lines.push(`export const ${exportKey} = ${parsedValue};`);
    }

    const content = lines.join("\n");

    const outputDir = path.join(__dirname, "src", "config");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

    const outputPath = path.join(outputDir, "EnvConfig.ts");
    const previousContent = fs.existsSync(outputPath)
      ? fs.readFileSync(outputPath, "utf-8")
      : null;

    if (previousContent === content) {
      console.log("EnvConfig.ts unchanged; skipping write.");
    } else {
      fs.writeFileSync(outputPath, content, "utf-8");
      console.log(
        `EnvConfig.ts generated with ${Object.keys(envVars).length} variables.`
      );
    }
    done();
  }
);

const copyAssetsTask = build.subTask("copy-static-assets", (_, __, done) => {
  const sourceDir = path.join(__dirname, "src", "assets");
  const targetDir = path.join(__dirname, "lib", "assets");

  if (!fs.existsSync(sourceDir)) {
    console.warn("⚠️  src/assets directory not found — skipping copy.");
    done();
    return;
  }

  try {
    if (fs.existsSync(targetDir)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
    copyDirectoryRecursive(sourceDir, targetDir);
  } catch (error) {
    console.error("Không thể sao chép thư mục assets:", error);
  }

  done();
});

build.configureWebpack.mergeConfig({
  additionalConfiguration: (generatedConfiguration) => {
    generatedConfiguration.resolve = generatedConfiguration.resolve || {};

    // Enable source maps for staging/dev to debug React errors
    if (process.env.NODE_ENV === 'staging' || !process.env.NODE_ENV) {
      generatedConfiguration.devtool = 'source-map';
      // Disable optimization to keep component names
      generatedConfiguration.optimization = {
        minimize: false
      };
    }

    generatedConfiguration.resolve.alias = {
      ...(generatedConfiguration.resolve.alias || {}),
      "@core": path.resolve(__dirname, "lib/core"),
      "@features": path.resolve(__dirname, "lib/features"),
      "@webparts": path.resolve(__dirname, "lib/webparts"),
      "@assets": path.resolve(__dirname, "lib/assets"),
      "@config": path.resolve(__dirname, "lib/config"),
    };
    generatedConfiguration.resolve.alias['xlsx-populate'] =
      require.resolve('xlsx-populate/browser/xlsx-populate');
    generatedConfiguration.resolve.fallback = {
      ...(generatedConfiguration.resolve.fallback || {}),
      stream: require.resolve('stream-browserify'),
      buffer: require.resolve('buffer/'),
      process: require.resolve('process/browser'),
      fs: false,
      crypto: false,
    };
    generatedConfiguration.plugins = (generatedConfiguration.plugins || []).concat([
      new webpack.ProvidePlugin({
        Buffer: ['buffer', 'Buffer'],
        process: 'process/browser',
      }),
    ]);
    return generatedConfiguration;
  },
});


const updatePackageSolutionTask = build.subTask(
  "update-package-solution",
  (_, __, done) => {
    const nodeEnv = process.env.NODE_ENV || '';
    const envFileName = nodeEnv === 'staging' ? '.env.staging' : '.env';
    const envPath = path.join(__dirname, envFileName);

    if (!fs.existsSync(envPath)) {
      console.warn(`⚠️  ${envFileName} not found — skipping package-solution update`);
      done();
      return;
    }

    const envVars = dotenv.parse(fs.readFileSync(envPath, "utf-8"));
    const solutionId = envVars["SOLUTION_ID"];
    const solutionName = envVars["SOLUTION_NAME"];
    const zipPackagePath = envVars["ZipPackagePath"];

    if (!solutionId || !solutionName || !zipPackagePath) {
      console.log("No SOLUTION_ID/NAME/PATH in env, skipping package-solution update.");
      done();
      return;
    }

    const packageSolutionPath = path.join(__dirname, "config", "package-solution.json");
    const packageSolution = JSON.parse(fs.readFileSync(packageSolutionPath, "utf-8"));

    if (packageSolution.solution.id !== solutionId || packageSolution.solution.name !== solutionName) {
      console.log(`[Config] Updating package-solution.json for ${nodeEnv || 'production'} environment...`);
      console.log(`   - ID: ${solutionId}`);
      console.log(`   - Name: ${solutionName}`);
      console.log(`   - Path: ${zipPackagePath}`);

      packageSolution.solution.id = solutionId;
      packageSolution.solution.name = solutionName;
      packageSolution.paths.zippedPackage = zipPackagePath;

      // Update Feature ID if present
      const featureId = envVars["FEATURE_ID"];
      if (featureId && packageSolution.solution.features && packageSolution.solution.features.length > 0) {
        console.log(`   - Feature ID: ${featureId}`);
        packageSolution.solution.features[0].id = featureId;
      }

      fs.writeFileSync(packageSolutionPath, JSON.stringify(packageSolution, null, 2));
    } else {
      console.log(`[Config] package-solution.json is already up to date.`);
    }

    done();
  }
);

const updateManifestsTask = build.subTask(
  "update-manifests",
  (_, __, done) => {
    const nodeEnv = process.env.NODE_ENV || '';
    const envFileName = nodeEnv === 'staging' ? '.env.staging' : '.env';
    const envPath = path.join(__dirname, envFileName);

    if (!fs.existsSync(envPath)) {
      console.warn(`⚠️  ${envFileName} not found — skipping manifest update`);
      done();
      return;
    }

    const envVars = dotenv.parse(fs.readFileSync(envPath, "utf-8"));
    const webpartId = envVars["WEBPART_ID"];
    const webpartName = envVars["WEBPART_NAME"];

    if (!webpartId || !webpartName) {
      console.log("No WEBPART_ID/NAME in env, skipping manifest update.");
      done();
      return;
    }

    const manifestPath = path.join(__dirname, "src", "webparts", "tss", "TssWebPart.manifest.json");
    if (fs.existsSync(manifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));

      if (manifest.id !== webpartId || manifest.preconfiguredEntries[0].title.default !== webpartName) {
        console.log(`[Config] Updating manifest for ${nodeEnv || 'production'} environment...`);
        console.log(`   - WebPart ID: ${webpartId}`);
        console.log(`   - WebPart Name: ${webpartName}`);

        manifest.id = webpartId;
        manifest.preconfiguredEntries[0].title.default = webpartName;

        fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
      } else {
        console.log(`[Config] Manifest is already up to date.`);
      }
    } else {
      console.warn(`⚠️  Manifest file not found at ${manifestPath}`);
    }

    done();
  }
);

build.rig.addPreBuildTask(generateEnvConfigTask);
build.rig.addPreBuildTask(updatePackageSolutionTask);
build.rig.addPreBuildTask(updateManifestsTask);
build.rig.addPreBuildTask(copyAssetsTask);


const getTasks = build.rig.getTasks;
build.rig.getTasks = function () {
  const result = getTasks.call(build.rig);

  result.set("serve", result.get("serve-deprecated"));

  return result;
};

build.initialize(require("gulp"));
