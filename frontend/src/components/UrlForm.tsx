          </div>

          <ul
            id="recent-urls-list"
            role="listbox"
            aria-label="Recent audit URLs"
            className="divide-y divide-border/40"
          >
            {recentUrls.map((item, index) => {
              const isActive = index === activeIndex;

              return (
                <li key={item} role="presentation">
                  <button
                    type="button"
                    id={`recent-url-${index}`}
                    role="option"
                    aria-selected={isActive}
                    dir="ltr"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleHistoryClick(item)}
                    className={`w-full cursor-pointer truncate px-4 py-2.5 text-start font-mono text-xs text-foreground transition-colors ${
                      isActive
                        ? "bg-muted/70"
                        : "hover:bg-muted/50"
                    }`}
                  >
                    {item}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
