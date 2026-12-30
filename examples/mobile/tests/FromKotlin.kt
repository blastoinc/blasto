import dev.blasto.price.Price

fun main() {
    PriceCheck.check { cents, percent -> Price.cents(cents, percent) }
}
