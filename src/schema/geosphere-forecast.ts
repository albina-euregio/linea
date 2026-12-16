import * as v from "valibot";

const forecastParameterValueSchema = v.object({
  name: v.string(),
  unit: v.string(),
  data: v.array(v.nullable(v.number())),
});

type ForecastFeatureSchema<K extends string> = v.ObjectSchema<
  {
    readonly type: v.LiteralSchema<"Feature", undefined>;
    readonly geometry: v.ObjectSchema<
      {
        readonly type: v.LiteralSchema<"Point", undefined>;
        readonly coordinates: v.TupleSchema<
          [v.NumberSchema<undefined>, v.NumberSchema<undefined>],
          undefined
        >;
      },
      undefined
    >;
    readonly properties: v.ObjectSchema<
      {
        readonly parameters: v.ObjectSchema<
          Record<K, v.OptionalSchema<typeof forecastParameterValueSchema, undefined>>,
          undefined
        >;
      },
      undefined
    >;
  },
  undefined
>;

/**
 * Spelled out, as the declaration of the inferred type would need (unexported) valibot internals
 * for the generic parameter keys.
 */
type GeosphereForecastSchema<K extends string> = v.ObjectSchema<
  {
    readonly reference_time: v.StringSchema<undefined>;
    readonly media_type: v.StringSchema<undefined>;
    readonly type: v.LiteralSchema<"FeatureCollection", undefined>;
    readonly version: v.StringSchema<undefined>;
    readonly timestamps: v.ArraySchema<v.StringSchema<undefined>, undefined>;
    readonly features: v.SchemaWithPipe<
      readonly [
        v.ArraySchema<ForecastFeatureSchema<K>, undefined>,
        v.MinLengthAction<v.InferOutput<ForecastFeatureSchema<K>>[], 1, undefined>,
      ]
    >;
  },
  undefined
>;

export function createGeosphereForecastSchema<const K extends string>(
  parameters: readonly K[],
): GeosphereForecastSchema<K> {
  const forecastParametersSchema = v.object(
    Object.fromEntries(
      parameters.map((p) => [p, v.optional(forecastParameterValueSchema)]),
    ) as Record<K, v.OptionalSchema<typeof forecastParameterValueSchema, undefined>>,
  );

  const forecastFeatureSchema = v.object({
    type: v.literal("Feature"),
    geometry: v.object({
      type: v.literal("Point"),
      coordinates: v.tuple([v.number(), v.number()]),
    }),
    properties: v.object({
      parameters: forecastParametersSchema,
    }),
  });

  return v.object({
    reference_time: v.string(),
    media_type: v.string(),
    type: v.literal("FeatureCollection"),
    version: v.string(),
    timestamps: v.array(v.string()),
    features: v.pipe(v.array(forecastFeatureSchema), v.minLength(1)),
  });
}
