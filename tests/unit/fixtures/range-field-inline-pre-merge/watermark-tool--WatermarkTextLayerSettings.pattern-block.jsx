      {(layer.templateCategory === "Social Media" ||
        layer.templateCategory === "Pattern") && (
        <div className="grid grid-cols-2 gap-4">
          <label
            className="block text-sm font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Density
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={layer.density || 1}
              onChange={(event) => onChange({ density: Number(event.target.value) })}
              className="w-full mt-2"
            />
          </label>
          <label
            className="block text-sm font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Icon Size
            <input
              type="range"
              min="0.4"
              max="2"
              step="0.05"
              value={layer.iconScale || 1}
              onChange={(event) =>
                onChange({ iconScale: Number(event.target.value) })
              }
              className="w-full mt-2"
            />
          </label>
        </div>
      )}
